<?php

namespace App;

use App\Models\Point;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Stands in for the four pole controllers until the real ones exist. It makes believable traffic and hands it to
 * the same code the device API runs (Point::record, Point::heartbeat), so the dashboard can't tell the difference.
 * Per point it keeps, in the cache: offline (the "Putuskan sambungan" button), radar, buffer (passes queued while
 * offline), until (generated up to), beat (last heartbeat), serial (for the button's sample passes).
 */
class Simulator
{
    // Expected passes per hour at one point, by WIB hour: shift change at 07 and 15-16, a quiet night.
    private const HOURLY = [1, 1, 1, 1, 1, 3, 14, 22, 10, 9, 8, 9, 12, 9, 10, 20, 16, 8, 5, 4, 3, 2, 2, 1];

    private const REGULARS = ['ZZ 1182 DK', 'ZZ 1367 ER', 'ZZ 1545 FL', 'ZZ 1703 GT', 'ZZ 1890 HM', 'ZZ 2216 JN', 'ZZ 2471 KR', 'ZZ 2638 LS',
        'ZZ 3012 DK', 'ZZ 3190 DM', 'ZZ 3457 ER', 'ZZ 3721 FL', 'ZZ 4129 GT', 'ZZ 4466 HM', 'ZZ 4830 JN', 'ZZ 5102 KR',
        'ZZ 5388 LS', 'ZZ 5751 GD', 'ZZ 5910 LM', 'ZZ 6243 DK', 'ZZ 6617 ER', 'ZZ 7035 FL', 'ZZ 7402 GT', 'ZZ 7869 HM'];

    private const OFFENDERS = ['ZZ 2041 HS', 'ZZ 8781 KA']; // the repeat offenders the seed data already has

    private const BUFFER = 5000; // passes a device keeps while offline before dropping the oldest

    private const HEARTBEAT = 20; // seconds

    public function __construct(private float $rate = 1) {}

    /** A fresh state, for the seeder: a point that has generated traffic up to $until. */
    public static function reset(Point $point, CarbonImmutable $until, bool $offline = false, array $buffer = []): void
    {
        Cache::put("sim:$point->id", [
            'offline' => $offline, 'radar' => 'Normal', 'buffer' => $buffer, 'until' => $until->toIso8601String(),
            'beat' => $offline ? null : $until->toIso8601String(), 'serial' => 0,
        ]);
    }

    /** Everything since the last tick: an online point sends it, an offline one queues it. */
    public function tick(Point $point, CarbonImmutable $now): void
    {
        $this->locked($point, function (array $state) use ($point, $now) {
            // Catch up a gap (nobody ran the simulator) only for the last week: older data isn't on most pages anyway.
            $from = CarbonImmutable::parse($state['until'])->max($now->subDays(7));
            $passes = $state['radar'] === 'Normal' ? $this->traffic($point, $from, $now) : [];
            $state['until'] = $now->toIso8601String();
            if ($state['offline']) {
                $state['buffer'] = array_slice([...$state['buffer'], ...$passes], -self::BUFFER);

                return $state;
            }
            if (! $state['beat'] || CarbonImmutable::parse($state['beat'])->addSeconds(self::HEARTBEAT)->lte($now)) {
                $point->heartbeat($state['radar']);
                $state['beat'] = $now->toIso8601String();
            }
            if ($passes) {
                $point->record($passes);
            }

            return $state;
        });
    }

    /** The "Simulasi perangkat" buttons (mockup simulate()): they act at once, the page shows it at the next poll. */
    public function scenario(Point $point, string $value, string $actor): string
    {
        $this->locked($point, function (array $state) use ($point, $value, $actor) {
            $now = CarbonImmutable::now();
            if ($value === 'offline') {
                $state['offline'] = true;
                $point->update(['online' => false]);
                if ($state['radar'] === 'Normal') {
                    $state['buffer'][] = $this->sample($point, $state, $now);
                }
            } elseif ($value === 'online') {
                $state['offline'] = false;
                foreach (array_chunk($state['buffer'], 500) as $batch) { // queued under the old rule, so before the heartbeat
                    $point->record($batch);
                }
                $state['buffer'] = [];
                $point->heartbeat($state['radar'], $actor);
                $state['beat'] = $now->toIso8601String();
            } else {
                $state['radar'] = ['fault' => 'Gangguan', 'idle' => 'Siaga', 'normal' => 'Normal'][$value];
                $sample = $value === 'normal' ? [$this->sample($point, $state, $now)] : [];
                if ($state['offline']) {
                    $state['buffer'] = [...$state['buffer'], ...$sample];
                } else {
                    $point->heartbeat($state['radar'], $actor);
                    $state['beat'] = $now->toIso8601String();
                    if ($sample) {
                        $point->record($sample);
                    }
                }
            }

            return $state;
        });
        $point->refresh();

        return "$point->name · ".($point->connected() ? $point->radar : 'Offline');
    }

    private function locked(Point $point, callable $change): void
    {
        Cache::lock("sim-lock:$point->id", 10)->block(5, function () use ($point, $change) {
            $state = Cache::get("sim:$point->id") ?? [
                'offline' => false, 'radar' => 'Normal', 'buffer' => [], 'until' => now()->toIso8601String(), 'beat' => null, 'serial' => 0,
            ];
            Cache::forever("sim:$point->id", $change($state));
        });
    }

    /** Random arrivals between $from and $now, more at shift change: at most one per 10-s slot. */
    private function traffic(Point $point, CarbonImmutable $from, CarbonImmutable $now): array
    {
        $passes = [];
        for ($at = $from; $at < $now; $at = $at->addSeconds(10)) {
            $slot = min(10, $at->diffInSeconds($now));
            $perHour = self::HOURLY[$at->setTimezone('Asia/Jakarta')->hour] * $this->rate;
            if (mt_rand() / mt_getrandmax() < $perHour * $slot / 3600) {
                $passes[] = $this->vehicle($point, $at->addMilliseconds((int) (mt_rand(0, 999) * $slot)));
            }
        }

        return $passes;
    }

    private function vehicle(Point $point, CarbonImmutable $time): array
    {
        $lane = $point->lanes ? mt_rand(1, $point->lanes) : null;
        $rule = $point->rule($lane);
        $offender = mt_rand(1, 100) <= 2;
        $roll = mt_rand(1, 1000);
        $speed = match (true) {
            $roll <= 7 => $rule['limit'] * 2 + mt_rand(-30, 30) / 10,                    // ~0.7 %: far too fast
            $roll <= 37 || ($offender && $roll <= 400) => $rule['limit'] + $rule['tolerance'] + mt_rand(5, 120) / 10, // ~3 %
            default => $this->normal($rule['limit'] - 3, 3),
        };
        $normal = $point->config['allowed'] === 'Menjauh' ? 'Menjauh' : 'Menuju';
        $direction = mt_rand(1, 1000) <= 5 ? ($normal === 'Menuju' ? 'Menjauh' : 'Menuju') : $normal; // ~0.5 % wrong way
        if ($point->config['allowed'] === 'Dua arah') {
            $direction = mt_rand(0, 1) ? 'Menuju' : 'Menjauh';
        }
        $plate = $offender ? self::OFFENDERS[mt_rand(0, 1)] : self::REGULARS[mt_rand(0, count(self::REGULARS) - 1)];

        return $this->pass($point, $time, max(5, round($speed, 1)), $direction, $lane, $plate, 15 + mt_rand(0, 230) / 10);
    }

    /** The mockup's sample(): every 5th button press is fast, the 4th and 5th go the wrong way. */
    private function sample(Point $point, array &$state, CarbonImmutable $time): array
    {
        $serial = ++$state['serial'];
        $lane = $point->lanes ? 1 + ($serial - 1) % $point->lanes : null;
        $rule = $point->rule($lane);
        $mode = ($serial - 1) % 5;
        $speed = $mode === 2 || $mode === 4 ? $rule['limit'] + $rule['tolerance'] + 1 : max($rule['limit'] / 2, $rule['limit'] - 3);
        $normal = $point->config['allowed'] === 'Menjauh' ? 'Menjauh' : 'Menuju';
        $direction = $mode >= 3 ? ($normal === 'Menuju' ? 'Menjauh' : 'Menuju') : $normal;

        return $this->pass($point, $time, $speed, $direction, $lane, 'ZZ 3190 DM', 26, clean: true);
    }

    /** One pass as the device sends it, with what its camera made of it when the rules ask for a photo. */
    private function pass(Point $point, CarbonImmutable $time, float $speed, string $direction, ?int $lane, string $plate, float $distance, bool $clean = false): array
    {
        $rule = $point->rule($lane);
        $config = $point->config;
        $wrong = $config['allowed'] !== 'Dua arah' && $direction !== $config['allowed'];
        $capture = ($speed > $rule['limit'] + $rule['tolerance'] && $config['captureSpeed']) || ($wrong && $config['captureWrong']);
        $unreadable = ! $clean && mt_rand(1, 100) <= 5;
        $read = $clean ? 1 : mt_rand(1, 10); // LPR: 8 in 10 right, 1 misread, 1 nothing
        $lpr = $point->pack === 'Advanced' && $capture && ! $unreadable
            ? ($read <= 8 ? $plate : ($read === 9 ? $this->misread($plate) : ''))
            : '';

        return [
            'uid' => (string) Str::ulid(), 'time' => $time->format('Y-m-d\TH:i:s.v\Z'), 'speed' => $speed,
            'direction' => $direction === 'Menjauh' ? 'receding' : 'approaching', 'distance' => round($distance, 1),
            'lane' => $lane, 'track' => $lane ? 'TR-'.mt_rand(3000, 9999) : null, 'plate' => $lpr,
            'evidence' => $capture ? ($unreadable ? 'unreadable' : 'available') : 'missing',
            'photo_plate' => $capture && ! $unreadable ? $plate : null,
        ];
    }

    /** One digit read as a look-alike, as a real LPR does. */
    private function misread(string $plate): string
    {
        $swaps = ['0' => '8', '1' => '7', '2' => '7', '3' => '8', '4' => '1', '5' => '6', '6' => '5', '7' => '1', '8' => '3', '9' => '8'];
        $digits = array_keys(array_filter(str_split($plate), 'ctype_digit'));
        $index = $digits[mt_rand(0, count($digits) - 1)];

        return substr_replace($plate, $swaps[$plate[$index]], $index, 1);
    }

    private function normal(float $mean, float $deviation): float
    {
        return $mean + $deviation * sqrt(-2 * log(mt_rand(1, mt_getrandmax()) / mt_getrandmax())) * cos(2 * M_PI * mt_rand() / mt_getrandmax());
    }
}
