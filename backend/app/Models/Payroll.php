<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Payroll extends Model
{
    use BelongsToCompany;

    protected $fillable = [
        'company_id', 'employee_id', 'month', 'period_start', 'period_end', 'wage_type', 'rate',
        'present_days', 'half_days', 'paid_leave_days', 'holiday_days', 'absent_days', 'payable_days',
        'worked_minutes', 'overtime_minutes', 'basic_earnings', 'overtime_amount', 'gross_earnings',
        'advance_deduction', 'other_deductions', 'adjustments', 'net_payable', 'paid_amount', 'status', 'finalized_at', 'finalized_by',
    ];

    protected $casts = [
        'period_start' => 'date:Y-m-d',
        'period_end' => 'date:Y-m-d',
        'finalized_at' => 'datetime',
        'adjustments' => 'array',
        'rate' => 'float', 'present_days' => 'float', 'half_days' => 'float', 'paid_leave_days' => 'float',
        'holiday_days' => 'float', 'absent_days' => 'float', 'payable_days' => 'float',
        'basic_earnings' => 'float', 'overtime_amount' => 'float', 'gross_earnings' => 'float',
        'advance_deduction' => 'float', 'other_deductions' => 'float', 'net_payable' => 'float', 'paid_amount' => 'float',
    ];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
    public function items(): HasMany { return $this->hasMany(PayrollItem::class); }
    public function payments(): HasMany { return $this->hasMany(EmployeePayment::class); }
    public function recoveries(): HasMany { return $this->hasMany(AdvanceRecovery::class); }

    public function getOutstandingAttribute(): float
    {
        return round(max(0, $this->net_payable - $this->paid_amount), 2);
    }

    protected $appends = ['outstanding'];
}
