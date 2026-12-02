<?php

namespace App;

use App\Models\AuditEntry;
use App\Models\Detection;
use App\Models\Point;
use App\Models\Setting;
use App\Models\User;
use App\Models\Violation;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * What the dashboard reads: the same WorkspaceSnapshot the mockup built in the browser (src/domain/model.ts),
 * scoped to the signed-in role like the mockup's scopedSnapshot (src/data/demo/snapshot.ts).
 */
class Workspace
{
    public const SYSTEM_ROLES = ['Admin', 'HSE', 'Viewer'];

    // ponytail: the dashboard filters and charts passes in the browser, so it gets every pass of this window
    // (≈700 a day from the simulator). A real site with far more traffic needs those filters on the server.
    public const RECORD_DAYS = 45;

    public const AUDIT_ROWS = 200;

    /** Times as the browser makes them (toISOString), so the dashboard can compare them as strings. */
    public static function iso(DateTimeInterface|string|null $value): ?string
    {
        if (is_string($value)) {
            return str_replace(' ', 'T', $value).'.000Z'; // straight from the database: UTC 'Y-m-d H:i:s'
        }

        return $value ? CarbonImmutable::instance($value)->utc()->format('Y-m-d\TH:i:s.v\Z') : null;
    }

    /** normalizePlate in the mockup: upper case, single spaces. */
    public static function plate(string $value): string
    {
        return preg_replace('/\s+/', ' ', strtoupper(trim($value)));
    }

    public static function level(array $policy, ?string $role, string $module): string
    {
        return $role ? ($policy[preg_replace('/-detail$/', '', $module)][$role] ?? 'none') : 'none';
    }

    public static function can(array $policy, ?string $role, string $module): bool
    {
        return in_array(self::level($policy, $role, $module), ['read', 'write'], true);
    }

    public static function manage(array $policy, ?string $role, string $module): bool
    {
        return self::level($policy, $role, $module) === 'write';
    }

    /** A point config as JSON: `lanes` stays an object even when empty (PHP would send []). */
    public static function config(array $config): array
    {
        return ['lanes' => (object) ($config['lanes'] ?? [])] + $config;
    }

    public static function user(User $user): array
    {
        return ['id' => 'u'.$user->id, 'name' => $user->name, 'email' => $user->email, 'role' => $user->role, 'active' => $user->active];
    }

    public static function roleName(string $role): string
    {
        $name = collect(Setting::get('roles'))->firstWhere('id', $role)['name'] ?? null;

        return $name ?? (in_array($role, self::SYSTEM_ROLES, true) ? $role : 'Peran tidak tersedia');
    }

    /** What the router needs before any page loads: who is signed in and what they may open. */
    public static function access(?User $user): array
    {
        return [
            'user' => $user ? self::user($user) : null,
            'permissions' => Setting::get('permissions'),
            'roleName' => $user ? self::roleName($user->role) : '',
        ];
    }

    /**
     * The whole snapshot, or only what changed: `cursor` (from the previous reply) says which passes and cases the
     * page already has. A reset (new epoch) or a different role or permission set sends everything again.
     */
    public static function snapshot(User $user, string $cursor): array
    {
        $now = CarbonImmutable::now();
        $role = $user->role;
        $permissions = Setting::get('permissions');
        $retention = Setting::get('retention');
        $since = $now->subDays($retention['days']);
        $recordsSince = $since->max($now->subDays(self::RECORD_DAYS));
        $epoch = Setting::get('epoch');
        $scope = md5($role.json_encode($permissions));
        [$oldEpoch, $oldScope, $lastId, $casesAt] = explode('|', $cursor) + ['', '', '0', ''];
        $full = $oldEpoch !== $epoch || $oldScope !== $scope;

        $rows = DB::table('detections')->where('time', '>=', $recordsSince)
            ->when(! $full, fn ($query) => $query->where('id', '>', (int) $lastId))->orderBy('id')->get();
        $lastId = $rows->max('id') ?? ($full ? 0 : (int) $lastId);

        $maySeeEvidence = self::can($permissions, $role, 'pelanggaran');
        $maySeePlates = self::can($permissions, $role, 'cari-plat') || self::can($permissions, $role, 'berulang');
        $cases = $maySeeEvidence || $maySeePlates
            ? Violation::where('time', '>=', $since)
                ->when(! $full && $casesAt, fn ($query) => $query->where('updated_at', '>=', $casesAt))->get()
            : collect();
        $casesAt = $now->format('Y-m-d H:i:s'); // with >= above: a case changed later in this same second comes again
        $photosSince = $now->subDays($retention['photoDays']);
        $mayManageUsers = self::can($permissions, $role, 'pengguna');

        return [
            'now' => self::iso($now),
            'points' => Point::orderBy('id')->get()->map(fn (Point $point) => self::point($point, $role, $permissions)),
            'records' => $rows->map(fn (object $row) => self::detection($row)),
            'cases' => $cases->map(fn (Violation $case) => self::violation($case, $maySeeEvidence, $photosSince)),
            'accounts' => $mayManageUsers ? User::orderBy('id')->get()->map(fn (User $account) => self::user($account)) : [],
            'roles' => $mayManageUsers ? Setting::get('roles') : [],
            'permissions' => $permissions,
            'retention' => $retention,
            'audit' => self::can($permissions, $role, 'audit')
                ? AuditEntry::orderByDesc('time')->orderByDesc('id')->limit(self::AUDIT_ROWS)->get()
                    ->map(fn (AuditEntry $entry) => ['time' => self::iso($entry->time)] + $entry->only('actor', 'action', 'target', 'note'))
                : [],
            'cursor' => implode('|', [$epoch, $scope, $lastId, $casesAt]),
            'full' => $full,
            'since' => self::iso($since),
            'recordsSince' => self::iso($recordsSince),
            'access' => self::access($user),
        ];
    }

    private static function point(Point $point, string $role, array $permissions): array
    {
        // As visiblePoint in the mockup: settings waiting for the device are shown only to those who may change them.
        $pending = $point->pending;
        if (! self::manage($permissions, $role, 'papan')) {
            $pending = null;
            if ($point->pending && self::manage($permissions, $role, 'pengaturan')) {
                $fields = ['limit', 'tolerance', 'lanes', ...($role === 'Admin' ? ['allowed', 'captureSpeed', 'captureWrong'] : [])];
                $draft = array_merge($point->config, Arr::only($point->pending, $fields));
                $pending = $draft == $point->config ? null : $draft;
            }
        }

        return [
            'id' => $point->id, 'name' => $point->name, 'pack' => $point->pack, 'lanes' => $point->lanes,
            'online' => $point->connected(),
            'radar' => $point->radar, 'config' => self::config($point->config),
            'pending' => $pending ? self::config($pending) : null, 'buffer' => [],
            'lastSeen' => self::iso($point->last_seen_at), 'appliedAt' => self::iso($point->applied_at),
        ];
    }

    private static function detection(object $row): array
    {
        return [
            'id' => Detection::code($row->id), 'point' => $row->point_id, 'time' => self::iso($row->time),
            'speed' => (float) $row->speed, 'limit' => (float) $row->speed_limit, 'tolerance' => (float) $row->tolerance,
            'direction' => $row->direction, 'lane' => $row->lane === null ? null : (int) $row->lane,
            'distance' => (float) $row->distance, 'track' => $row->track, 'flags' => json_decode($row->flags),
        ];
    }

    private static function violation(Violation $case, bool $maySeeEvidence, CarbonImmutable $photosSince): array
    {
        $row = [
            'id' => $case->id, 'recordId' => Detection::code($case->detection_id), 'point' => $case->point_id,
            'time' => self::iso($case->time), 'source' => $case->source, 'status' => $case->status,
            'originalPlate' => $case->original_plate, 'verifiedPlate' => $case->verified_plate,
            'evidence' => $case->evidence, 'plateUnreadable' => $case->plate_unreadable, 'audit' => $case->history,
        ];
        // An uploaded photo lives in storage/app/public; a simulated case names one of the dashboard's sample photos.
        $photo = str_contains($case->photo ?? '', '/') ? ['photoUrl' => '/storage/'.$case->photo] : ['photo' => $case->photo];
        $photo = array_filter($photo + ['photoPlate' => $case->photo_plate]);

        if (! $maySeeEvidence) { // plate search only: verified plates, no photo, no camera read, no review history
            return ['originalPlate' => '', 'evidence' => 'missing', 'audit' => []] + Arr::except($row, 'plateUnreadable');
        }
        if ($case->evidence !== 'missing' && $case->time->lt($photosSince)) {
            return ['evidence' => 'expired'] + $row;
        }

        return $row + $photo;
    }
}
