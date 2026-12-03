<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class Shift extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'name', 'start_time', 'end_time', 'grace_minutes', 'half_day_minutes', 'full_day_minutes', 'overtime_after_minutes', 'is_default'];

    protected $casts = ['is_default' => 'boolean'];
}
