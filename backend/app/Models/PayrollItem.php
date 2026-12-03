<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PayrollItem extends Model
{
    protected $fillable = ['payroll_id', 'type', 'code', 'label', 'amount', 'meta'];

    protected $casts = ['amount' => 'float', 'meta' => 'array'];
}
