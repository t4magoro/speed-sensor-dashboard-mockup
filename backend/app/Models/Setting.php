<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Site-wide values kept as JSON: permissions (module → role → none/read/write), roles, retention, epoch. */
class Setting extends Model
{
    public $incrementing = false;

    public $timestamps = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    public static function get(string $key): mixed
    {
        return self::find($key)?->value;
    }

    public static function put(string $key, mixed $value): void
    {
        self::updateOrCreate(['key' => $key], ['value' => $value]);
    }
}
