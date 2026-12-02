<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** "Riwayat perubahan": who changed which setting, account or rule. */
class AuditEntry extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['time' => 'datetime'];
    }

    public static function add(string $actor, string $action, string $target, string $note): void
    {
        self::create(['time' => now(), 'actor' => $actor, 'action' => $action, 'target' => $target, 'note' => $note]);
    }
}
