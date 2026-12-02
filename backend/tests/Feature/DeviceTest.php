<?php

namespace Tests\Feature;

use App\Models\AuditEntry;
use App\Models\Detection;
use App\Models\Point;
use App\Models\Violation;
use App\Simulator;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** The device API (README "API perangkat") and the simulator that stands in for the devices. */
class DeviceTest extends TestCase
{
    private function device(string $point, string $path, array $body): TestResponse
    {
        Point::find($point)->update(['token_hash' => hash('sha256', "token-$point")]);

        return $this->postJson("/api/device/$path", $body, ['Authorization' => "Bearer token-$point"]);
    }

    private function pass(array $values = []): array
    {
        return $values + ['uid' => 'p-1', 'time' => '2026-12-02T07:30:00.000Z', 'speed' => 31, 'direction' => 'approaching', 'distance' => 24.5];
    }

    public function test_health_answers_for_the_deploy_check(): void
    {
        $this->getJson('/api/health')->assertOk()->assertJson(['version' => 'dev']);
    }

    public function test_only_a_points_own_token_gets_in(): void
    {
        $this->postJson('/api/device/heartbeat', ['radar' => 'Normal'])->assertUnauthorized();
        $this->postJson('/api/device/heartbeat', ['radar' => 'Normal'], ['Authorization' => 'Bearer nope'])->assertUnauthorized();
        $this->artisan('point:token', ['point' => 'P02'])->assertSuccessful();
        $this->assertNotNull(Point::find('P02')->token_hash);
        $this->assertArrayNotHasKey('token_hash', Point::find('P02')->toArray());
    }

    public function test_passes_are_judged_by_the_points_rule_and_a_retried_upload_is_skipped(): void
    {
        Point::find('P01')->update(['config' => ['lanes' => [3 => ['limit' => 40]]] + Point::find('P01')->config]);
        $this->device('P01', 'passes', ['passes' => [
            $this->pass(['lane' => 1, 'track' => 'TR-1', 'plate' => ' zz  2041 hs ']),
            $this->pass(['uid' => 'p-2', 'lane' => 3]),                                  // 31 is fine under lane 3's 40
            $this->pass(['uid' => 'p-3', 'speed' => 12, 'direction' => 'receding']),    // the wrong way
            $this->pass(['uid' => 'p-4', 'speed' => 25]),                               // exactly limit + tolerance: fine
        ]])->assertOk()->assertExactJson(['accepted' => 4, 'duplicates' => 0]);

        $rows = Detection::where('point_id', 'P01')->whereIn('uid', ['p-1', 'p-2', 'p-3', 'p-4'])->orderBy('id')->get();
        $this->assertSame([['speed'], [], ['wrong'], []], $rows->pluck('flags')->all());
        $this->assertSame([20.0, 40.0, 20.0, 20.0], $rows->pluck('speed_limit')->all());
        $case = Violation::firstWhere('detection_id', $rows[0]->id);
        $this->assertSame(['PLG-'.substr(Detection::code($rows[0]->id), 4), 'LPR', 'ZZ 2041 HS', 'missing'], [$case->id, $case->source, $case->original_plate, $case->evidence]);
        $this->assertTrue(Point::find('P01')->connected());

        $this->device('P01', 'passes', ['passes' => [$this->pass(), $this->pass(['uid' => 'p-5'])]])
            ->assertExactJson(['accepted' => 1, 'duplicates' => 1]);
    }

    public function test_a_clock_in_the_future_or_unset_becomes_now_and_bad_data_is_refused(): void
    {
        $this->device('P02', 'passes', ['passes' => [$this->pass(['time' => '2031-01-01T00:00:00Z']), $this->pass(['uid' => 'p-2', 'time' => '1970-01-01T00:00:10Z'])]])->assertOk();
        $this->assertSame(['2026-12-02 07:32:30', '2026-12-02 07:32:30'], Detection::where('point_id', 'P02')->latest('id')->limit(2)->get()->map(fn ($row) => $row->time->format('Y-m-d H:i:s'))->all());

        $this->device('P02', 'passes', ['passes' => [$this->pass(['speed' => 'fast'])]])->assertUnprocessable();
        $this->device('P02', 'passes', ['passes' => []])->assertUnprocessable();
        $this->device('P02', 'passes', ['passes' => [$this->pass(['direction' => 'Menuju'])]])->assertUnprocessable();
        $this->device('P02', 'heartbeat', ['radar' => 'Rusak'])->assertUnprocessable();
    }

    public function test_an_uploaded_photo_becomes_the_cases_evidence(): void
    {
        Storage::fake('public');
        Point::find('P02')->update(['token_hash' => hash('sha256', 'token-P02')]);
        $this->post('/api/device/passes', ['passes' => [$this->pass(['photo' => UploadedFile::fake()->create('cam.jpg', 80, 'image/jpeg')])]],
            ['Authorization' => 'Bearer token-P02', 'Accept' => 'application/json'])->assertOk();

        $case = Violation::where('point_id', 'P02')->latest('time')->first();
        $this->assertSame(['available', 'CCTV'], [$case->evidence, $case->source]);
        Storage::disk('public')->assertExists($case->photo);
        $shown = collect($this->as(1)->snapshot()['cases'])->firstWhere('id', $case->id);
        $this->assertSame("/storage/$case->photo", $shown['photoUrl']);
    }

    public function test_a_heartbeat_returns_the_config_and_applies_settings_saved_while_offline(): void
    {
        $this->as(1)->command(['type' => 'rules', 'point' => 'P04', 'values' => ['limit' => 15, 'tolerance' => 3]])->assertOk();
        $this->device('P04', 'heartbeat', ['radar' => 'Siaga'])->assertOk()
            ->assertJsonPath('config.limit', 15)->assertJsonPath('config.tolerance', 3)->assertJsonPath('config.lanes', []);
        $point = Point::find('P04');
        $this->assertSame([true, 'Siaga', null], [$point->connected(), $point->radar, $point->pending]);
        $this->assertSame(['Perangkat', 'Aturan diterapkan', 'P04 Bengkel'], array_values(AuditEntry::latest('id')->first()->only('actor', 'action', 'target')));
        $this->assertStringContainsString('"lanes":{}', $this->device('P04', 'heartbeat', ['radar' => 'Normal'])->getContent()); // an object, as the device expects
    }

    public function test_the_simulator_fills_the_hours_since_its_last_run_and_obeys_the_scenario_buttons(): void
    {
        mt_srand(42);
        $simulator = new Simulator;
        $before = Detection::count();
        $this->travel(6)->hours(); // 14:32 → 20:32 WIB: about 70 passes a point
        foreach (Point::all() as $point) {
            $simulator->tick($point, CarbonImmutable::now());
        }
        $p02 = Detection::where('point_id', 'P02')->where('uid', 'not like', 'seed-%');
        $this->assertGreaterThan(30, $p02->count());
        $this->assertLessThanOrEqual(now()->format('Y-m-d H:i:s'), $p02->max('time'));
        $this->assertTrue(Point::find('P02')->connected());
        $this->assertNotNull(Detection::where('point_id', 'P01')->where('uid', 'not like', 'seed-%')->value('lane')); // Advanced: lanes
        $this->assertSame(0, Detection::where('point_id', 'P04')->where('uid', 'not like', 'seed-%')->count()); // offline: queued
        $queued = count(Cache::get('sim:P04')['buffer']);
        $this->assertGreaterThan(30, $queued);

        $this->as(1)->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'online'])->assertOk();
        $this->assertSame($queued, Detection::where('point_id', 'P04')->where('uid', 'not like', 'seed-%')->count() + 1); // + the seeded one
        $this->assertSame([], Cache::get('sim:P04')['buffer']);

        $this->command(['type' => 'scenario', 'point' => 'P02', 'value' => 'fault'])->assertOk();
        $count = Detection::count();
        $this->travel(2)->hours();
        $simulator->tick(Point::find('P02'), CarbonImmutable::now());
        $this->assertSame($count, Detection::count()); // a faulty radar measures nothing
        $this->assertGreaterThan($before + 150, $count);
    }
}
