<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdvanceRecovery extends Model
{
    protected $fillable = ['employee_advance_id', 'payroll_id', 'amount'];

    protected $casts = ['amount' => 'float'];

    public function advance(): BelongsTo { return $this->belongsTo(EmployeeAdvance::class, 'employee_advance_id'); }
    public function payroll(): BelongsTo { return $this->belongsTo(Payroll::class); }
}
