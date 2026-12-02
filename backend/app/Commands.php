<?php

namespace App;

use App\Models\AuditEntry;
use App\Models\Point;
use App\Models\Setting;
use App\Models\User;
use App\Models\Violation;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

/**
 * The dashboard's write actions (RepositoryCommand in src/data/contracts.ts). Ported one to one from the mockup's
 * browser backend (src/data/demo/commands.ts, points.ts, src/domain/point-config.ts, case-review.ts), with the same
 * checks and the same Indonesian messages, so the pages behave as they did.
 */
class Commands
{
    private const MODULE = [
        'board' => 'papan', 'rules' => 'pengaturan', 'scenario' => 'titik', 'review' => 'pelanggaran',
        'account' => 'pengguna', 'create-account' => 'pengguna', 'permissions' => 'pengguna', 'create-role' => 'pengguna',
        'update-role' => 'pengguna', 'delete-role' => 'pengguna', 'retention' => 'retensi', 'reset' => 'retensi',
    ];

    public const MODULES = [
        'ringkasan', 'titik', 'log', 'statistik', 'pelanggaran', 'cari-plat', 'berulang', 'laporan',
        'papan', 'pengaturan', 'pengguna', 'retensi', 'audit',
    ];

    private const EDITABLE = ['titik', 'log', 'statistik', 'pelanggaran', 'laporan', 'papan', 'pengaturan', 'retensi'];

    private const RULES = ['limit', 'tolerance', 'lanes'];

    private const EQUIPMENT = ['allowed', 'captureSpeed', 'captureWrong'];

    private const BOARD = [
        'warning', 'idle', 'language', 'brightness', 'brightnessMode', 'scheduleMode',
        'scheduleStart', 'scheduleEnd', 'idleDisplay', 'showFaces', 'minDisplaySpeed',
    ];

    private function __construct(private User $user) {}

    /** Runs one command for the signed-in user and returns the message the page shows. */
    public static function run(User $user, array $command): string
    {
        $type = $command['type'] ?? '';
        $module = self::MODULE[$type] ?? null;
        if (! $module || ! Workspace::manage(Setting::get('permissions'), $user->role, $module) || ($type === 'reset' && $user->role !== 'Admin')) {
            self::fail('Akun ini tidak memiliki izin untuk tindakan tersebut.');
        }
        $commands = new self($user);

        return match ($type) {
            'board', 'rules' => $commands->configure($command),
            'scenario' => $commands->scenario($command),
            'review' => $commands->review($command),
            'account' => $commands->account($command),
            'create-account' => $commands->createAccount($command),
            'permissions' => $commands->permissions($command),
            'create-role', 'update-role', 'delete-role' => $commands->role($command),
            'retention' => $commands->retention($command),
            'reset' => $commands->reset(),
        };
    }

    /** Every refusal is a 422 with the message the page shows next to the form. */
    private static function fail(string $message): never
    {
        abort(422, $message);
    }

    private function audit(string $action, string $target, string $note): void
    {
        AuditEntry::add($this->user->name, $action, $target, $note);
    }

    private static function number(mixed $value): bool
    {
        return is_int($value) || (is_float($value) && is_finite($value));
    }

    private static function point(mixed $id): Point
    {
        return Point::find(is_string($id) ? $id : '') ?? self::fail('Titik pantau tidak ditemukan.');
    }

    // ---- Points: rules and LED sign (saveConfiguration, updateRules, updateBoard) ----

    private function configure(array $command): string
    {
        $point = self::point($command['point'] ?? null);
        $values = is_array($command['values'] ?? null) ? $command['values'] : [];
        $current = $point->pending ?? $point->config;
        $board = $command['type'] === 'board';
        $next = $board ? self::board($current, $values) : self::rules($point, $current, $values, $this->user->role === 'Admin');

        // An online device gets the new settings with its next heartbeat; an offline one when it reconnects.
        $online = $point->connected();
        $point->fill($online ? ['config' => $next, 'pending' => null, 'applied_at' => now()] : ['pending' => $next])->save();

        $summary = $board
            ? "{$next['warning']} · {$next['brightness']}% · ".($next['scheduleMode'] === 'always' ? 'Selalu menyala' : "{$next['scheduleStart']}–{$next['scheduleEnd']} WIB")
            : "Batas dari {$current['limit']} ke {$next['limit']} km/j. Toleransi dari {$current['tolerance']} ke {$next['tolerance']} km/j.";
        $this->audit($board ? 'Pengaturan papan LED' : 'Aturan titik', $point->label(), $summary.($online ? '' : ' · menunggu sinkronisasi').'.');

        if (! $online) {
            return 'Pengaturan disimpan dan menunggu sinkronisasi.';
        }

        return $board ? 'Pengaturan papan LED diterapkan.' : 'Aturan titik diperbarui.';
    }

    private static function only(array $values, array $fields): void
    {
        if (array_diff(array_keys($values), $fields)) {
            self::fail('Akun ini tidak memiliki izin untuk mengubah pengaturan tersebut.');
        }
    }

    private static function validRule(mixed $limit, mixed $tolerance): bool
    {
        return self::number($limit) && $limit > 0 && self::number($tolerance) && $tolerance >= 0 && $tolerance < $limit;
    }

    private static function rules(Point $point, array $current, array $values, bool $admin): array
    {
        self::only($values, $admin ? [...self::RULES, ...self::EQUIPMENT] : self::RULES);
        $next = array_merge($current, $values);
        if (! self::validRule($next['limit'], $next['tolerance'])) {
            self::fail('Masukkan batas di atas nol dan toleransi yang lebih kecil dari batas.');
        }
        $next['lanes'] = is_array($next['lanes']) ? $next['lanes'] : [];
        foreach ($next['lanes'] as $lane => $rule) {
            $rule = is_array($rule) ? $rule : [];
            $valid = is_int($lane) && $lane >= 1 && $lane <= $point->lanes
                && self::validRule($rule['limit'] ?? $next['limit'], $rule['tolerance'] ?? $next['tolerance']);
            if (! $valid) {
                self::fail("Periksa batas dan toleransi lajur $lane.");
            }
        }
        if (! in_array($next['allowed'], ['Menuju', 'Menjauh', 'Dua arah'], true)
            || ! is_bool($next['captureSpeed']) || ! is_bool($next['captureWrong'])) {
            self::fail('Pilih arah dan pemicu foto yang tersedia.');
        }

        return $next;
    }

    private static function board(array $current, array $values): array
    {
        self::only($values, self::BOARD);
        $next = array_merge($current, $values);
        $next['warning'] = trim((string) $next['warning']);
        $next['idle'] = trim((string) $next['idle']);
        if ($next['warning'] === '' || $next['idle'] === '') {
            self::fail('Isi pesan pelanggaran dan siaga.');
        }
        if (! is_int($next['brightness']) || $next['brightness'] < 0 || $next['brightness'] > 100) {
            self::fail('Isi kecerahan antara 0 dan 100 persen.');
        }
        if (! self::number($next['minDisplaySpeed']) || $next['minDisplaySpeed'] < 0
            || (array_key_exists('minDisplaySpeed', $values) && $next['minDisplaySpeed'] > $current['limit'])) {
            self::fail("Isi kecepatan minimum antara 0 dan {$current['limit']} km/j.");
        }
        if (! in_array($next['language'], ['id', 'both', 'en'], true) || ! in_array($next['idleDisplay'], ['limit', 'logo', 'blank'], true)
            || ! in_array($next['brightnessMode'], ['auto', 'schedule'], true) || ! in_array($next['scheduleMode'], ['always', 'time'], true)
            || ! is_bool($next['showFaces'])) {
            self::fail('Pilih mode tampilan, bahasa, kecerahan, dan jadwal yang tersedia.');
        }
        $clock = fn (mixed $value) => is_string($value) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value);
        if ($next['scheduleMode'] === 'time'
            && (! $clock($next['scheduleStart']) || ! $clock($next['scheduleEnd']) || $next['scheduleStart'] === $next['scheduleEnd'])) {
            self::fail('Isi jam mulai dan selesai yang berbeda, atau pilih jadwal Selalu menyala.');
        }
        foreach (['scheduleStart', 'scheduleEnd'] as $field) {
            $next[$field] = $clock($next[$field]) ? $next[$field] : $current[$field];
        }

        return $next;
    }

    /** The "Simulasi perangkat" buttons: the simulated device disconnects, reconnects or changes radar state. */
    private function scenario(array $command): string
    {
        $value = $command['value'] ?? '';
        if (! in_array($value, ['offline', 'online', 'fault', 'idle', 'normal'], true)) {
            self::fail('Pilih skenario perangkat yang tersedia.');
        }

        return (new Simulator)->scenario(self::point($command['point'] ?? null), $value, $this->user->name);
    }

    // ---- Case review (updateReview) ----

    private function review(array $command): string
    {
        $since = now()->subDays(Setting::get('retention')['days']);
        $entry = Violation::where('id', (string) ($command['id'] ?? ''))->where('time', '>=', $since)->first()
            ?? self::fail('Kasus tidak ditemukan.');
        $note = trim((string) ($command['note'] ?? ''));
        if (mb_strlen($note) > 300) {
            self::fail('Gunakan maksimal 300 karakter untuk catatan.');
        }

        $previous = $entry->status;
        $next = $command['status'] ?? '';
        $starting = $previous === 'Baru' && $next === 'Ditinjau';
        $reopening = in_array($previous, ['Ditandai', 'Diabaikan'], true) && $next === 'Ditinjau';
        $saving = $previous === 'Ditinjau' && in_array($next, ['Ditinjau', 'Ditandai', 'Diabaikan'], true);
        if (! $starting && ! $reopening && ! $saving) {
            self::fail('Mulai tinjau atau buka kembali kasus sebelum menyimpan hasil.');
        }
        if ($reopening && $note === '') {
            self::fail('Isi alasan sebelum membuka kembali kasus.');
        }

        $key = fn (string $plate) => str_replace(' ', '', Workspace::plate($plate));
        $previousReference = $entry->verified_plate ?: $entry->original_plate;
        $previousPlate = $entry->plate_unreadable ? '' : $previousReference;
        $previousDisplay = $entry->plate_unreadable ? 'plat tidak terbaca' : ($previousPlate ?: 'plat belum diverifikasi');
        $verified = $entry->verified_plate;
        $unreadable = $entry->plate_unreadable;
        if ($saving && array_key_exists('plate', $command)) {
            $verified = Workspace::plate((string) $command['plate']);
            if ($verified !== '' && ! preg_match('/^[A-Z0-9 ]{4,16}$/', $verified)) {
                self::fail('Gunakan 4–16 huruf, angka, atau spasi untuk plat.');
            }
            $unreadable = $verified === '';
            $correcting = $previousReference !== '' && ($verified !== '' || $entry->verified_plate !== '')
                && $key($verified) !== $key($previousReference);
            if ($correcting && $note === '') {
                self::fail('Isi catatan untuk koreksi plat.');
            }
        }
        if ($saving && $next !== 'Ditinjau' && $note === '') {
            self::fail('Isi catatan untuk keputusan akhir.');
        }

        $nextPlate = $verified ?: ($unreadable ? '' : $entry->original_plate); // the camera's read stays as it was (FR-C2)
        $nextDisplay = $unreadable ? 'plat tidak terbaca' : ($nextPlate ?: 'plat belum diverifikasi');
        $evidence = in_array($entry->evidence, ['available', 'unreadable'], true) ? ($unreadable ? 'unreadable' : 'available') : $entry->evidence;
        $entry->update([
            'status' => $next, 'verified_plate' => $verified, 'plate_unreadable' => $unreadable, 'evidence' => $evidence,
            'history' => [...$entry->history, [
                'time' => Workspace::iso(now()), 'actor' => $this->user->name, 'note' => $note,
                'before' => "$previous · $previousDisplay", 'after' => "$next · $nextDisplay",
                'beforePlate' => $previousPlate, 'afterPlate' => $nextPlate,
            ]],
        ]);

        return match (true) {
            $starting => "Tinjauan $entry->id dimulai.",
            $reopening => "Kasus $entry->id dibuka kembali.",
            default => "Tinjauan $entry->id disimpan.",
        };
    }

    // ---- Accounts, roles and permissions ----

    private static function roleExists(mixed $role): bool
    {
        return is_string($role) && in_array($role, array_column(Setting::get('roles'), 'id'), true);
    }

    private static function email(mixed $value): string
    {
        $email = strtolower(trim((string) $value));
        if (strlen($email) > 254) {
            self::fail('Email terlalu panjang.');
        }

        return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : self::fail('Masukkan alamat email yang valid.');
    }

    private static function uniqueEmail(string $email, ?int $except = null): void
    {
        if (User::where('email', $email)->when($except, fn ($query) => $query->whereKeyNot($except))->exists()) {
            self::fail('Email sudah digunakan oleh akun demo lain.');
        }
    }

    private function account(array $command): string
    {
        $id = preg_match('/^u(\d+)$/', (string) ($command['id'] ?? ''), $match) ? (int) $match[1] : 0;
        $account = User::find($id) ?? self::fail('Akun tidak ditemukan.');
        $role = $command['role'] ?? null;
        $active = $command['active'] ?? null;
        if ($account->is($this->user) && ($role !== 'Admin' || $active !== true)) {
            self::fail('Akun Admin yang sedang digunakan harus tetap aktif sebagai Admin.');
        }
        if (! is_bool($active) || ! self::roleExists($role)) {
            self::fail('Pilih peran dan status akun yang tersedia.');
        }
        $email = self::email($command['email'] ?? $account->email);
        self::uniqueEmail($email, $account->id);

        $changes = implode(' ', array_filter([
            $account->role !== $role ? 'Peran berubah dari '.Workspace::roleName($account->role).' ke '.Workspace::roleName($role).'.' : null,
            $account->active !== $active ? 'Akun '.($active ? 'diaktifkan' : 'dinonaktifkan').'.' : null,
            $account->email !== $email ? "Email berubah dari $account->email ke $email." : null,
        ]));
        if (! $changes) {
            return 'Data akun sudah sesuai.';
        }
        $this->audit('Akses pengguna', $account->name, $changes);
        $account->update(['role' => $role, 'active' => $active, 'email' => $email]);

        return 'Akun demo diperbarui.';
    }

    private function createAccount(array $command): string
    {
        $name = trim((string) ($command['name'] ?? ''));
        if (mb_strlen($name) < 2) {
            self::fail('Isi nama lengkap, minimal 2 karakter.');
        }
        if (mb_strlen($name) > 80) {
            self::fail('Gunakan maksimal 80 karakter untuk nama.');
        }
        $email = self::email($command['email'] ?? '');
        $role = $command['role'] ?? null;
        $active = $command['active'] ?? null;
        if (! is_bool($active) || ! self::roleExists($role)) {
            self::fail('Pilih peran pengguna yang tersedia.');
        }
        self::uniqueEmail($email);
        User::create(['name' => $name, 'email' => $email, 'role' => $role, 'active' => $active, 'password' => 'demo123']);
        $this->audit('Pengguna ditambahkan', $name, "$email · ".Workspace::roleName($role).' · '.($active ? 'Aktif' : 'Nonaktif').'.');

        return 'Akun demo berhasil ditambahkan.';
    }

    /** allowedAccessLevels: Admin always manages users; some modules can only be read. */
    private static function levels(string $module, string $role): array
    {
        if ($module === 'pengguna' && $role === 'Admin') {
            return ['write'];
        }

        return in_array($module, self::EDITABLE, true) ? ['none', 'read', 'write'] : ['none', 'read'];
    }

    private function permissions(array $command): string
    {
        $policy = Setting::get('permissions');
        $invalid = fn () => self::fail('Periksa pilihan izin untuk setiap peran.');
        if (array_key_exists('values', $command)) {
            $values = $command['values'];
            foreach (self::MODULES as $module) {
                foreach (Workspace::SYSTEM_ROLES as $role) {
                    in_array($values[$module][$role] ?? null, self::levels($module, $role), true) || $invalid();
                    $policy[$module][$role] = $values[$module][$role];
                }
            }
        } else {
            $changes = $command['changes'] ?? null;
            is_array($changes) || $invalid();
            foreach ($changes as $change) {
                [$module, $role, $level] = [$change['module'] ?? '', $change['role'] ?? '', $change['level'] ?? ''];
                $valid = in_array($module, self::MODULES, true) && in_array($role, Workspace::SYSTEM_ROLES, true)
                    && in_array($level, self::levels($module, $role), true);
                $valid || $invalid();
                $policy[$module][$role] = $level;
            }
        }
        Setting::put('permissions', $policy);
        $this->audit('Izin per fitur', 'Matriks peran', 'Izin akses fitur diperbarui.');

        return 'Izin per fitur disimpan.';
    }

    private function role(array $command): string
    {
        $type = $command['type'];
        $creating = $type === 'create-role';
        $id = $creating ? 'role-'.Str::uuid() : (string) ($command['id'] ?? '');
        if (in_array($id, Workspace::SYSTEM_ROLES, true)) {
            self::fail('Peran bawaan hanya dapat diubah izinnya melalui matriks.');
        }
        $roles = Setting::get('roles');
        $permissions = Setting::get('permissions');
        $index = array_search($id, array_column($roles, 'id'), true);
        $existing = $index === false ? null : $roles[$index];

        if ($type === 'delete-role') {
            $existing ?? self::fail('Peran tidak ditemukan.');
            if (User::where('role', $id)->exists()) {
                self::fail('Peran masih digunakan. Ganti peran pengguna sebelum menghapusnya.');
            }
            array_splice($roles, $index, 1);
            foreach (self::MODULES as $module) {
                unset($permissions[$module][$id]);
            }
            Setting::put('roles', $roles);
            Setting::put('permissions', $permissions);
            $this->audit('Peran dihapus', $existing['name'], 'Peran dan izinnya dihapus.');

            return 'Peran dihapus.';
        }

        if (! $creating && ! $existing) {
            self::fail('Peran tidak ditemukan.');
        }
        $name = preg_replace('/\s+/', ' ', trim((string) ($command['name'] ?? '')));
        $description = trim((string) ($command['description'] ?? ''));
        match (true) {
            mb_strlen($name) < 2 => self::fail('Isi nama peran, minimal 2 karakter.'),
            mb_strlen($name) > 48 => self::fail('Gunakan maksimal 48 karakter untuk nama peran.'),
            mb_strlen($description) > 160 => self::fail('Gunakan maksimal 160 karakter untuk deskripsi.'),
            default => null,
        };
        foreach ($roles as $role) {
            if ($role['id'] !== $id && mb_strtolower($role['name']) === mb_strtolower($name)) {
                self::fail('Nama peran sudah digunakan.');
            }
        }
        $levels = $command['permissions'] ?? [];
        $valid = is_array($levels) && ($levels === [] || ! array_is_list($levels));
        foreach ($valid ? $levels : [] as $module => $level) {
            $valid = $valid && in_array($module, self::MODULES, true) && in_array($level, self::levels($module, $id), true);
        }
        $valid || self::fail('Periksa pilihan izin untuk peran ini.');

        $changed = array_filter(self::MODULES, fn ($module) => isset($levels[$module]) && $levels[$module] !== ($permissions[$module][$id] ?? 'none'));
        foreach ($changed as $module) {
            $permissions[$module][$id] = $levels[$module];
        }
        if ($existing) {
            $note = implode(' ', array_filter([
                $existing['name'] !== $name ? "Nama berubah dari {$existing['name']} ke $name." : null,
                $existing['description'] !== $description ? 'Deskripsi diperbarui.' : null,
                $changed ? 'Izin diperbarui pada '.count($changed).' fitur.' : null,
            ]));
            if (! $note) {
                return 'Data peran sudah sesuai.';
            }
            $roles[$index] = compact('id', 'name', 'description');
        } else {
            $roles[] = compact('id', 'name', 'description');
        }
        Setting::put('roles', $roles);
        Setting::put('permissions', $permissions);
        if ($existing) {
            $this->audit('Peran diperbarui', $name, $note);

            return 'Peran diperbarui.';
        }
        $this->audit('Peran ditambahkan', $name, $changed ? 'Izin diberikan untuk '.count($changed).' fitur.' : 'Peran dibuat tanpa akses fitur.');

        return 'Peran ditambahkan.';
    }

    // ---- Retention and demo reset ----

    private function retention(array $command): string
    {
        $days = $command['values']['days'] ?? null;
        $photoDays = $command['values']['photoDays'] ?? null;
        if (! is_int($days) || $days <= 0 || ! is_int($photoDays) || $photoDays <= 0) {
            self::fail('Isi masa simpan dengan jumlah hari di atas nol.');
        }
        $old = Setting::get('retention');
        $this->audit('Retensi', 'Kebijakan data', "Masa simpan data dari {$old['days']} ke $days hari dan foto dari {$old['photoDays']} ke $photoDays hari.");
        Setting::put('retention', ['days' => $days, 'photoDays' => $photoDays]);

        return 'Masa simpan diperbarui.';
    }

    private function reset(): string
    {
        app(DatabaseSeeder::class)->run();
        // As in the mockup: only the original demo Admin (u1) stays signed in; anyone else signs in again.
        if ($this->user->id !== 1) {
            Auth::guard('web')->logout();
            request()->session()->invalidate();
        }

        return 'Data simulasi dikembalikan ke kondisi awal.';
    }
}
