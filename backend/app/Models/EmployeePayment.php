<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmployeePayment extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'employee_id', 'payroll_id', 'amount', 'paid_on', 'payment_method', 'reference', 'notes', 'created_by'];

    protected $casts = ['paid_on' => 'date:Y-m-d', 'amount' => 'float'];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
    public function payroll(): BelongsTo { return $this->belongsTo(Payroll::class); }
}
