<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One vehicle pass: the peak speed a device measured for one vehicle. Never changed after it is stored. */
class Detection extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'time' => 'datetime', 'flags' => 'array', 'speed' => 'float', 'speed_limit' => 'float',
            'tolerance' => 'float', 'distance' => 'float',
        ];
    }

    /** The id the dashboard shows: DET-00042. */
    public static function code(int $id): string
    {
        return 'DET-'.str_pad((string) $id, 5, '0', STR_PAD_LEFT);
    }
}
