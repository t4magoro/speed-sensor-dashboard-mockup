<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A case: a pass over the limit or against the allowed direction, with its evidence and HSE review. */
class Violation extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['time' => 'datetime', 'plate_unreadable' => 'boolean', 'history' => 'array'];
    }
}
