<?php

namespace Tests\Feature;

use App\Models\Detection;
use App\Models\Point;
use App\Models\User;
use App\Models\Violation;
use Tests\TestCase;

/** The dashboard API (src/data/api.ts). Ported from the mockup's browser-backend tests, same cases and messages. */
class DashboardTest extends TestCase
{
    public function test_a_viewer_signs_in_and_sees_only_what_the_role_allows(): void
    {
        $this->getJson('/api/snapshot')->assertUnauthorized();
        $this->refused($this->postJson('/api/login', ['email' => 'viewer@demo.local', 'password' => 'salah']), '/kata sandi/');
        $this->postJson('/api/login', ['email' => ' Viewer@demo.local ', 'password' => 'demo123'])
            ->assertOk()->assertJsonPath('user', ['id' => 'u3', 'name' => 'Sari Lestari', 'email' => 'viewer@demo.local', 'role' => 'Viewer', 'active' => true]);

        $data = $this->snapshot();
        $this->assertGreaterThan(2700, count($data['records']));
        $this->assertCount(4, $data['points']);
        $this->assertSame([[], [], []], [$data['cases'], $data['accounts'], $data['audit']]);
        $this->assertTrue(collect($data['points'])->every(fn ($point) => $point['pending'] === null && $point['buffer'] === []));
        $this->assertDoesNotMatchRegularExpression('/ZZ 2041 HS|originalPlate|verifiedPlate/', json_encode($data));
        $this->refused($this->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'offline']), '/izin/');

        $this->postJson('/api/logout')->assertNoContent();
        $this->getJson('/api/me')->assertUnauthorized();
    }

    public function test_login_attempts_are_limited_per_account_not_per_office(): void
    {
        foreach (range(1, 10) as $attempt) {
            $this->postJson('/api/login', ['email' => 'viewer@demo.local', 'password' => 'salah'])->assertUnprocessable();
        }
        $this->postJson('/api/login', ['email' => ' Viewer@demo.local ', 'password' => 'demo123'])->assertTooManyRequests();
        $this->postJson('/api/login', ['email' => 'hse@demo.local', 'password' => 'demo123'])->assertOk(); // same address
    }

    public function test_the_snapshot_sends_only_what_changed_since_the_cursor(): void
    {
        $this->travel(5)->seconds(); // the seed was written a few seconds before the page opened
        $first = $this->as(1)->snapshot();
        $this->assertTrue($first['full']);
        $this->assertSame('2026-12-02T07:32:35.000Z', $first['now']);
        $this->assertSame(['P01' => true, 'P02' => true, 'P03' => true, 'P04' => false], array_column($first['points'], 'online', 'id'));

        $this->travel(5)->seconds();
        $quiet = $this->snapshot($first['cursor']);
        $this->assertSame([false, [], []], [$quiet['full'], $quiet['records'], $quiet['cases']]);

        $this->travel(5)->seconds();
        $this->as(1)->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'normal'])->assertOk();
        $this->as(2)->command(['type' => 'review', 'id' => 'PLG-104', 'status' => 'Ditinjau'])->assertOk();
        $changed = $this->as(1)->snapshot($quiet['cursor']);
        $this->assertSame(['P01'], array_column($changed['records'], 'point'));
        $this->assertSame(['PLG-104'], array_column($changed['cases'], 'id'));

        $this->as(1)->command(['type' => 'reset'])->assertOk();
        $this->assertTrue($this->snapshot($changed['cursor'])['full']); // a new epoch: the page reloads everything
    }

    public function test_the_signed_in_admin_stays_admin_and_a_deactivated_account_is_signed_out(): void
    {
        $this->refused($this->as(1)->command(['type' => 'account', 'id' => 'u1', 'active' => false, 'role' => 'Viewer']), '/Admin/');
        $this->command(['type' => 'account', 'id' => 'u2', 'active' => true, 'role' => 'Viewer'])->assertOk();
        $this->assertSame('Viewer', User::find(2)->role);
        $this->command(['type' => 'account', 'id' => 'u2', 'active' => false, 'role' => 'HSE'])->assertOk();

        $this->refused($this->postJson('/api/login', ['email' => 'hse@demo.local', 'password' => 'demo123']), '/kata sandi/');
        $this->as(2)->getJson('/api/snapshot')->assertUnauthorized(); // the session still open in another browser
    }

    public function test_only_admin_creates_accounts_with_unique_normalized_emails(): void
    {
        $draft = ['type' => 'create-account', 'name' => ' Nadia Putri ', 'email' => ' Nadia@demo.local ', 'role' => 'Viewer', 'active' => true];
        $this->command($draft)->assertUnauthorized();
        $this->refused($this->as(2)->command($draft), '/izin/');

        $this->as(1)->command($draft)->assertOk();
        $this->refused($this->command(['email' => 'nadia@demo.local'] + $draft), '/sudah digunakan/');
        $this->refused($this->command(['email' => 'bukan-email'] + $draft), '/email/');
        $admin = $this->snapshot();
        $this->assertCount(4, $admin['accounts']);
        $account = collect($admin['accounts'])->firstWhere('email', 'nadia@demo.local');
        $this->assertSame(['Nadia Putri', 'Viewer', true], [$account['name'], $account['role'], $account['active']]);
        $this->assertSame(['Pengguna ditambahkan', 'Nadia Putri'], [$admin['audit'][0]['action'], $admin['audit'][0]['target']]);

        $this->postJson('/api/login', ['email' => 'nadia@demo.local', 'password' => 'demo123'])->assertOk()->assertJsonPath('user.role', 'Viewer');
        $this->assertSame([], $this->snapshot()['accounts']);
        $this->refused($this->command($draft), '/izin/');
    }

    public function test_reset_signs_out_an_admin_who_is_not_the_original_one(): void
    {
        $this->as(1)->command(['type' => 'create-account', 'name' => 'Admin Tambahan', 'email' => 'cadangan@demo.local', 'role' => 'Admin', 'active' => true]);
        $this->as(User::firstWhere('email', 'cadangan@demo.local'))->command(['type' => 'reset'])->assertOk()->assertJsonPath('access.user', null);
        $this->assertNull(User::firstWhere('email', 'cadangan@demo.local'));

        $this->as(1)->command(['type' => 'account', 'id' => 'u2', 'role' => 'Admin', 'active' => true])->assertOk();
        $this->as(2)->command(['type' => 'reset'])->assertOk()->assertJsonPath('access.user', null);
        $this->assertSame('HSE', User::find(2)->role);

        $this->as(1)->command(['type' => 'reset'])->assertOk()->assertJsonPath('access.user.id', 'u1'); // u1 stays signed in
    }

    public function test_changing_the_login_email_keeps_the_account(): void
    {
        $this->refused($this->as(1)->command(['type' => 'account', 'id' => 'u1', 'email' => 'viewer@demo.local', 'role' => 'Admin', 'active' => true]), '/sudah digunakan/');
        $this->command(['type' => 'account', 'id' => 'u1', 'email' => ' Admin.Baru@demo.local ', 'role' => 'Admin', 'active' => true])
            ->assertOk()->assertJsonPath('access.user.email', 'admin.baru@demo.local');
        $this->assertSame('Email berubah dari admin@demo.local ke admin.baru@demo.local.', $this->snapshot()['audit'][0]['note']);
        $this->refused($this->postJson('/api/login', ['email' => 'admin@demo.local', 'password' => 'demo123']), '/kata sandi/');
        $this->postJson('/api/login', ['email' => 'admin.baru@demo.local', 'password' => 'demo123'])->assertJsonPath('user.id', 'u1');
    }

    public function test_read_and_write_permissions_are_enforced_one_by_one(): void
    {
        $policy = $this->as(1)->snapshot()['permissions'];
        $policy['papan']['Viewer'] = 'write';
        $policy['cari-plat']['Viewer'] = 'read';
        $policy['statistik']['Viewer'] = 'none';
        $policy['pelanggaran']['HSE'] = 'read';
        $this->command(['type' => 'permissions', 'values' => $policy])->assertOk();
        $this->refused($this->command(['type' => 'permissions', 'values' => array_replace_recursive($policy, ['pengguna' => ['Admin' => 'none']])]), '/izin/');

        $viewer = $this->as(3)->snapshot();
        $this->assertTrue(collect($viewer['cases'])->contains(fn ($case) => $case['verifiedPlate'] !== ''));
        $this->assertTrue(collect($viewer['cases'])->every(fn ($case) => $case['originalPlate'] === '' && $case['evidence'] === 'missing' && $case['audit'] === [] && ! isset($case['photoPlate'])));
        $this->command(['type' => 'board', 'point' => 'P01', 'values' => ['warning' => 'PELAN SEKARANG']])->assertOk();
        $this->refused($this->command(['type' => 'permissions', 'values' => $policy]), '/izin/');
        $this->refused($this->as(2)->command(['type' => 'review', 'id' => 'PLG-104', 'status' => 'Ditinjau']), '/izin/');
    }

    public function test_pending_rules_show_apart_when_admin_only_reads_the_board(): void
    {
        $this->as(1)->command(['type' => 'board', 'point' => 'P04', 'values' => ['warning' => 'PESAN BARU']])
            ->assertOk()->assertJsonPath('message', 'Pengaturan disimpan dan menunggu sinkronisasi.');
        $permissions = $this->snapshot()['permissions'];
        $permissions['papan']['Admin'] = 'read';
        $this->command(['type' => 'permissions', 'values' => $permissions])->assertOk();
        $this->command(['type' => 'rules', 'point' => 'P04', 'values' => ['allowed' => 'Dua arah']])->assertOk();
        $pending = collect($this->snapshot()['points'])->firstWhere('id', 'P04')['pending'];
        $this->assertSame(['Dua arah', 'PELAN!'], [$pending['allowed'], $pending['warning']]);
    }

    public function test_hse_sees_pending_speed_rules_but_only_active_equipment_and_board_settings(): void
    {
        $this->as(1)->command(['type' => 'board', 'point' => 'P04', 'values' => ['warning' => 'HATI-HATI']]);
        $this->command(['type' => 'rules', 'point' => 'P04', 'values' => ['limit' => 25, 'allowed' => 'Dua arah']]);
        $hse = collect($this->as(2)->snapshot()['points'])->firstWhere('id', 'P04')['pending'];
        $this->assertSame([25, 'Menuju', 'PELAN!'], [$hse['limit'], $hse['allowed'], $hse['warning']]);
        $this->command(['type' => 'rules', 'point' => 'P04', 'values' => ['limit' => 30]])->assertOk();
        $admin = collect($this->as(1)->snapshot()['points'])->firstWhere('id', 'P04')['pending'];
        $this->assertSame([30, 'Dua arah', 'HATI-HATI'], [$admin['limit'], $admin['allowed'], $admin['warning']]);
    }

    public function test_equipment_and_board_changes_stay_restricted_and_lane_rules_are_checked(): void
    {
        $this->refused($this->as(2)->command(['type' => 'board', 'point' => 'P01', 'values' => ['warning' => 'HATI-HATI']]), '/izin/');
        $this->refused($this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['allowed' => 'Dua arah']]), '/izin/');
        $this->refused($this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['lanes' => [2 => ['limit' => 5]]]]), '/lajur/');
        $this->refused($this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['lanes' => [5 => ['limit' => 25]]]]), '/lajur/');
        $this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['lanes' => [2 => ['limit' => 25]]]])->assertOk();
        $this->assertSame([2 => ['limit' => 25]], $this->snapshot()['points'][0]['config']['lanes']);

        $this->refused($this->as(1)->command(['type' => 'board', 'point' => 'P01', 'values' => ['brightness' => 101]]), '/kecerahan/');
        $this->refused($this->command(['type' => 'board', 'point' => 'P01', 'values' => ['scheduleEnd' => '06:00']]), '/jadwal/');
    }

    public function test_settings_saved_offline_wait_and_the_queue_is_judged_by_the_old_lane_rule(): void
    {
        $this->as(1)->command(['type' => 'rules', 'point' => 'P01', 'values' => ['lanes' => [1 => ['limit' => 25]]]])->assertOk();
        $before = Detection::count();
        $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'offline'])->assertJsonPath('message', 'Gerbang Utama · Offline');
        $this->command(['type' => 'board', 'point' => 'P01', 'values' => ['warning' => 'HATI-HATI']]);
        $this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['limit' => 30, 'lanes' => []]]);
        $offline = $this->snapshot()['points'][0];
        $this->assertSame([$before, 20, 30, 'HATI-HATI'], [Detection::count(), $offline['config']['limit'], $offline['pending']['limit'], $offline['pending']['warning']]);

        $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'online'])->assertJsonPath('message', 'Gerbang Utama · Normal');
        $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'online']);
        $online = $this->snapshot();
        $this->assertSame([30, 'HATI-HATI', null], [$online['points'][0]['config']['limit'], $online['points'][0]['config']['warning'], $online['points'][0]['pending']]);
        $this->assertSame(['Aturan diterapkan', 'Rani Pratama'], [$online['audit'][0]['action'], $online['audit'][0]['actor']]);
        $this->assertSame($before + 1, Detection::count());
        $this->assertSame(['P01', 1, 25.0, 5.0], array_values(Detection::latest('id')->first()->only('point_id', 'lane', 'speed_limit', 'tolerance')));

        $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => 'normal']);
        $this->assertSame(30.0, Detection::latest('id')->first()->speed_limit);
    }

    public function test_a_queued_pass_keeps_the_capture_switches_of_its_time_and_gets_one_case(): void
    {
        $this->as(1);
        foreach (['normal', 'normal', 'offline'] as $value) {
            $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => $value]);
        }
        $this->command(['type' => 'rules', 'point' => 'P01', 'values' => ['captureSpeed' => false, 'captureWrong' => false]]);
        foreach (['online', 'normal', 'normal'] as $value) {
            $this->command(['type' => 'scenario', 'point' => 'P01', 'value' => $value]);
        }
        [$queued, $wrongWay, $both] = Detection::where('uid', 'not like', 'seed-%')->orderBy('id')->get()->slice(2)->values();
        $this->assertSame(['speed'], $queued->flags);
        $this->assertSame(['available', 'ZZ 3190 DM'], [Violation::firstWhere('detection_id', $queued->id)->evidence, Violation::firstWhere('detection_id', $queued->id)->original_plate]);
        $this->assertSame(['wrong'], $wrongWay->flags);
        $this->assertSame(['speed', 'wrong'], $both->flags);
        $this->assertSame([['missing', '']], Violation::where('detection_id', $both->id)->get()->map(fn ($case) => [$case->evidence, $case->original_plate])->all());
    }

    public function test_retention_hides_old_photos_and_cases_and_reset_restores_it(): void
    {
        $case = fn () => collect($this->snapshot()['cases'])->firstWhere('id', 'PLG-011');
        $this->as(1);
        $this->assertSame('expired', $case()['evidence']);
        $this->command(['type' => 'retention', 'values' => ['days' => 365, 'photoDays' => 120]])->assertOk();
        $this->assertSame('available', $case()['evidence']);
        $this->command(['type' => 'retention', 'values' => ['days' => 45, 'photoDays' => 90]])->assertOk();
        $this->assertNull($case());
        $this->assertSame('Retensi', $this->snapshot()['audit'][0]['action']);
        $this->refused($this->command(['type' => 'review', 'id' => 'PLG-011', 'status' => 'Ditinjau', 'note' => 'Arsip']), '/Kasus/');
        $this->command(['type' => 'reset'])->assertOk();
        $this->assertSame(['days' => 365, 'photoDays' => 90], $this->snapshot()['retention']);
    }

    public function test_a_review_needs_a_start_and_a_note_for_final_decisions_and_plate_corrections(): void
    {
        $review = fn (array $values) => $this->command(['type' => 'review', 'id' => 'PLG-104'] + $values);
        $this->as(2);
        $this->refused($review(['status' => 'Ditandai', 'note' => 'Bukti jelas.']), '/tinjau/');
        $review(['status' => 'Ditinjau'])->assertOk()->assertJsonPath('message', 'Tinjauan PLG-104 dimulai.');
        $this->refused($review(['status' => 'Ditinjau', 'plate' => 'ZZ 2041 HS']), '/catatan/');
        $this->refused($review(['status' => 'Ditandai', 'plate' => 'ZZ 2014 HS']), '/catatan/');
        $review(['status' => 'Ditandai', 'plate' => ' zz  2041 hs ', 'note' => 'Koreksi urutan angka.'])->assertOk();

        $entry = collect($this->snapshot()['cases'])->firstWhere('id', 'PLG-104');
        $this->assertSame(['Ditandai', 'ZZ 2014 HS', 'ZZ 2041 HS'], [$entry['status'], $entry['originalPlate'], $entry['verifiedPlate']]);
        $last = end($entry['audit']);
        $this->assertSame(['Dimas Saputra', 'ZZ 2014 HS', 'ZZ 2041 HS', 'Koreksi urutan angka.'], [$last['actor'], $last['beforePlate'], $last['afterPlate'], $last['note']]);
        $this->refused($review(['status' => 'Ditinjau']), '/alasan/');
        $review(['status' => 'Ditinjau', 'note' => 'Verifikasi ulang.'])->assertJsonPath('message', 'Kasus PLG-104 dibuka kembali.');
    }

    public function test_a_first_cctv_plate_is_recorded_apart_from_the_camera_read(): void
    {
        $this->as(2)->command(['type' => 'review', 'id' => 'PLG-103', 'status' => 'Ditinjau'])->assertOk();
        $this->command(['type' => 'review', 'id' => 'PLG-103', 'status' => 'Ditinjau', 'plate' => 'ZZ 3214 HS'])->assertOk();
        $entry = collect($this->snapshot()['cases'])->firstWhere('id', 'PLG-103');
        $this->assertSame(['', 'ZZ 3214 HS', 'CCTV'], [$entry['originalPlate'], $entry['verifiedPlate'], $entry['source']]);
        $this->assertSame(['', 'ZZ 3214 HS'], [end($entry['audit'])['beforePlate'], end($entry['audit'])['afterPlate']]);
    }

    public function test_roles_are_created_renamed_and_deleted_only_when_unused(): void
    {
        $draft = ['type' => 'create-role', 'name' => 'Operator Shift', 'description' => 'Memeriksa log kendaraan.'];
        $this->as(1)->command($draft)->assertOk();
        $role = collect($this->snapshot()['roles'])->firstWhere('name', 'Operator Shift');
        $this->assertMatchesRegularExpression('/^role-[0-9a-f-]+$/', $role['id']);
        $this->refused($this->command(['name' => ' operator  shift '] + $draft), '/sudah digunakan/');
        $this->refused($this->command(['name' => 'hse'] + $draft), '/sudah digunakan/');

        $this->command(['type' => 'update-role', 'id' => $role['id'], 'name' => 'Operator Gerbang', 'description' => '', 'permissions' => ['log' => 'read', 'statistik' => 'write']])->assertOk();
        $this->command(['type' => 'account', 'id' => 'u2', 'role' => $role['id'], 'active' => true])->assertOk();
        $this->assertStringContainsString('Operator Gerbang', $this->snapshot()['audit'][0]['note']);
        $this->as(2)->getJson('/api/me')->assertJsonPath('roleName', 'Operator Gerbang')
            ->assertJsonPath("permissions.log.{$role['id']}", 'read')->assertJsonPath("permissions.statistik.{$role['id']}", 'write');
        $this->assertSame([[], 0], [$this->snapshot()['roles'], count($this->snapshot()['cases'])]);

        $this->refused($this->as(1)->command(['type' => 'delete-role', 'id' => 'HSE']), '/bawaan/');
        $this->refused($this->command(['type' => 'update-role', 'id' => 'Admin', 'name' => 'Pengelola', 'description' => '']), '/bawaan/');
        $this->refused($this->command(['type' => 'delete-role', 'id' => $role['id']]), '/masih digunakan/');
        $this->command(['type' => 'account', 'id' => 'u2', 'role' => 'HSE', 'active' => true])->assertOk();
        $this->command(['type' => 'delete-role', 'id' => $role['id']])->assertOk();
        $this->assertArrayNotHasKey($role['id'], $this->snapshot()['permissions']['log']);
        $this->refused($this->command(['type' => 'account', 'id' => 'u2', 'role' => $role['id'], 'active' => true]), '/peran/');
    }

    public function test_the_device_scenario_buttons_act_at_once(): void
    {
        $this->as(1)->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'online'])->assertJsonPath('message', 'Bengkel · Normal');
        $this->assertTrue(Point::find('P04')->connected());
        $this->assertTrue(Detection::where('uid', 'seed-DET-03099')->exists()); // the pass P04 held while offline
        $this->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'fault'])->assertJsonPath('message', 'Bengkel · Gangguan');
        $this->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'offline'])->assertJsonPath('message', 'Bengkel · Offline');
        $this->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'idle'])->assertJsonPath('message', 'Bengkel · Offline');
        $this->command(['type' => 'scenario', 'point' => 'P04', 'value' => 'online'])->assertJsonPath('message', 'Bengkel · Siaga');
    }
}
