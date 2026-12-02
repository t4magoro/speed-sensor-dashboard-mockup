<?php

namespace Database\Seeders;

use App\Models\Point;
use App\Models\Setting;
use App\Models\User;
use App\Simulator;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * The partner's demo data (makeDemoData() in src/data/demo/fixtures.ts, exported with `npm run seed:export`), moved
 * in time so its "now" (2 Dec 2026, 14:32 WIB) is the last 14:32 WIB that has passed: the demo always looks recent,
 * and the simulator fills the hours since. Also what "Kembalikan data awal" runs. Device tokens survive it.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $demo = json_decode(file_get_contents(database_path('demo-seed.json')), true);
        $anchor = CarbonImmutable::now('Asia/Jakarta')->setTime(14, 32);
        $anchor = ($anchor->isFuture() ? $anchor->subDay() : $anchor)->utc();
        $offset = $anchor->getTimestamp() - CarbonImmutable::parse($demo['now'])->getTimestamp();
        $at = fn (string $time) => CarbonImmutable::parse($time)->addSeconds($offset)->utc();
        $tokens = Point::pluck('token_hash', 'id');

        Schema::withoutForeignKeyConstraints(function () {
            foreach (['violations', 'detections', 'audit_entries', 'points', 'settings', 'users'] as $table) {
                DB::table($table)->truncate();
            }
        });

        foreach ($demo['accounts'] as $account) {
            User::forceCreate(['id' => (int) substr($account['id'], 1), 'password' => 'demo123'] + $account);
        }
        foreach (['permissions', 'roles', 'retention'] as $key) {
            Setting::put($key, $demo[$key]);
        }
        Setting::put('epoch', (string) Str::ulid()); // open pages see a new epoch and reload everything

        foreach ($demo['points'] as $point) {
            Point::create([
                'id' => $point['id'], 'name' => $point['name'], 'pack' => $point['pack'], 'lanes' => $point['lanes'],
                'config' => $point['config'], 'online' => $point['online'], 'radar' => $point['radar'],
                'last_seen_at' => $at($point['lastSeen']), 'token_hash' => $tokens[$point['id']] ?? null,
            ]);
        }

        $ids = []; // the fixture's DET-… ids become row ids, in the same order
        foreach (array_chunk($demo['records'], 500) as $chunk) {
            DB::table('detections')->insert(array_map(function (array $record) use (&$ids, $at) {
                $ids[$record['id']] = count($ids) + 1;

                return [
                    'id' => $ids[$record['id']], 'point_id' => $record['point'], 'uid' => "seed-{$record['id']}",
                    'time' => $at($record['time'])->format('Y-m-d H:i:s'), 'speed' => $record['speed'],
                    'speed_limit' => $record['limit'], 'tolerance' => $record['tolerance'], 'direction' => $record['direction'],
                    'lane' => $record['lane'], 'distance' => $record['distance'], 'track' => $record['track'],
                    'flags' => json_encode($record['flags']),
                ];
            }, $chunk));
        }

        DB::table('violations')->insert(array_map(fn (array $case) => [
            'id' => $case['id'], 'detection_id' => $ids[$case['recordId']], 'point_id' => $case['point'],
            'time' => $at($case['time'])->format('Y-m-d H:i:s'), 'source' => $case['source'], 'status' => $case['status'],
            'original_plate' => $case['originalPlate'], 'verified_plate' => $case['verifiedPlate'],
            'plate_unreadable' => $case['plateUnreadable'], 'evidence' => $case['evidence'],
            'photo' => $case['photo'] ?? null, 'photo_plate' => $case['photoPlate'] ?? null,
            'history' => json_encode(array_map(fn (array $step) => ['time' => $at($step['time'])->format('Y-m-d\TH:i:s.v\Z')] + $step, $case['audit'])),
            'created_at' => now(), 'updated_at' => now(),
        ], $demo['cases']));

        DB::table('audit_entries')->insert(array_map(fn (array $entry) => [
            'time' => $at($entry['time'])->format('Y-m-d H:i:s'),
        ] + array_intersect_key($entry, array_flip(['actor', 'action', 'target', 'note'])), $demo['audit']));

        // The simulator carries on from the anchor. P04 starts offline, with the pass its device still holds.
        foreach (Point::all() as $point) {
            $buffer = collect($demo['points'])->firstWhere('id', $point->id)['buffer'];
            Simulator::reset($point, $anchor, ! $point->online, array_map(fn (array $record) => [
                'uid' => "seed-{$record['id']}", 'time' => $at($record['time'])->format('Y-m-d\TH:i:s.v\Z'),
                'speed' => $record['speed'], 'direction' => $record['direction'] === 'Menjauh' ? 'receding' : 'approaching',
                'distance' => $record['distance'], 'lane' => $record['lane'], 'track' => $record['track'],
            ], $buffer));
        }
    }
}
