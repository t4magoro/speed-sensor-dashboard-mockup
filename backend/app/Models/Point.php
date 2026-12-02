<?php

namespace App\Models;

use App\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/** A measurement point: one pole with radar, LED sign, camera and controller, which is "the device". */
class Point extends Model
{
    public const OFFLINE_AFTER = 180; // seconds without contact: three missed 60-s heartbeats

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return [
            'config' => 'array', 'pending' => 'array', 'online' => 'boolean',
            'applied_at' => 'datetime', 'last_seen_at' => 'datetime',
        ];
    }

    /** The point whose device token this is (Authorization: Bearer …), or a 401. */
    public static function fromToken(Request $request): self
    {
        $token = (string) $request->bearerToken();

        return ($token === '' ? null : self::firstWhere('token_hash', hash('sha256', $token)))
            ?? abort(401, 'Invalid device token');
    }

    /** Up and heard from lately: a device that lost power never says goodbye. */
    public function connected(): bool
    {
        return $this->online && (bool) $this->last_seen_at?->gte(now()->subSeconds(self::OFFLINE_AFTER));
    }

    public function label(): string
    {
        return "$this->id $this->name";
    }

    /** Limit and tolerance for a lane: the lane's own rule where it has one, else the point's (mockup effectiveRule). */
    public function rule(?int $lane): array
    {
        $own = $lane === null ? [] : ($this->config['lanes'][$lane] ?? []);

        return ['limit' => $own['limit'] ?? $this->config['limit'], 'tolerance' => $own['tolerance'] ?? $this->config['tolerance']];
    }

    /** The device is up and reports its radar. Settings saved while it was offline become active now. */
    public function heartbeat(string $radar, string $actor = 'Perangkat'): array
    {
        $this->fill(['online' => true, 'last_seen_at' => now(), 'radar' => $radar]);
        if ($this->pending) {
            $this->fill(['config' => $this->pending, 'pending' => null, 'applied_at' => now()]);
            AuditEntry::add($actor, 'Aturan diterapkan', $this->label(), 'Perangkat tersambung kembali.');
        }
        $this->save();

        return Workspace::config($this->config);
    }

    /**
     * Passes from the device's queue. A uid already stored is a retried upload and is skipped.
     * Each pass: uid, time, speed, direction (approaching|receding), distance, lane?, track?, plate?, photo? (upload).
     * The simulator may also set evidence and photo_plate (the plate drawn on a bundled sample photo).
     */
    public function record(array $passes): array
    {
        $accepted = DB::transaction(function () use ($passes) {
            $accepted = 0;
            foreach ($passes as $pass) {
                if (! Detection::where('point_id', $this->id)->where('uid', $pass['uid'])->exists()) {
                    $this->store($pass);
                    $accepted++;
                }
            }
            $this->fill(['online' => true, 'last_seen_at' => now()])->save();

            return $accepted;
        });

        return ['accepted' => $accepted, 'duplicates' => count($passes) - $accepted];
    }

    private function store(array $pass): void
    {
        $time = CarbonImmutable::parse($pass['time'])->utc();
        if ($time->year < 2020 || $time->isFuture()) { // a Pi has no battery clock: never trust it into the future
            $time = CarbonImmutable::now();
        }
        $lane = isset($pass['lane']) ? (int) $pass['lane'] : null;
        $rule = $this->rule($lane);
        $direction = $pass['direction'] === 'receding' ? 'Menjauh' : 'Menuju';
        $flags = [];
        if ($pass['speed'] > $rule['limit'] + $rule['tolerance']) {
            $flags[] = 'speed';
        }
        if ($this->config['allowed'] !== 'Dua arah' && $direction !== $this->config['allowed']) {
            $flags[] = 'wrong';
        }

        $detection = Detection::create([
            'point_id' => $this->id, 'uid' => $pass['uid'], 'time' => $time, 'speed' => $pass['speed'],
            'speed_limit' => $rule['limit'], 'tolerance' => $rule['tolerance'], 'direction' => $direction, 'lane' => $lane,
            'distance' => $pass['distance'], 'track' => $pass['track'] ?? null, 'flags' => $flags,
        ]);
        if (! $flags) {
            return;
        }
        $photo = $pass['photo'] ?? null;
        $evidence = $pass['evidence'] ?? ($photo ? 'available' : 'missing');
        Violation::create([
            'id' => 'PLG-'.substr(Detection::code($detection->id), 4), 'detection_id' => $detection->id,
            'point_id' => $this->id, 'time' => $time, 'source' => $this->pack === 'Advanced' ? 'LPR' : 'CCTV',
            'original_plate' => Workspace::plate($pass['plate'] ?? ''), 'evidence' => $evidence,
            'plate_unreadable' => $evidence === 'unreadable', 'history' => [],
            'photo' => $photo instanceof UploadedFile ? $photo->store('evidence', 'public') : null,
            'photo_plate' => $pass['photo_plate'] ?? null,
        ]);
    }
}
