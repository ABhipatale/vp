<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalaryStructure extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'employee_id', 'wage_type', 'daily_rate', 'monthly_salary', 'overtime_rate_per_hour', 'paid_leaves_per_month', 'effective_from', 'is_current'];

    protected $casts = [
        'effective_from' => 'date:Y-m-d',
        'is_current' => 'boolean',
        'daily_rate' => 'float',
        'monthly_salary' => 'float',
        'overtime_rate_per_hour' => 'float',
    ];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
}
