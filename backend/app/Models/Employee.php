<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Employee extends Model
{
    use BelongsToCompany, SoftDeletes;

    protected $fillable = [
        'company_id', 'user_id', 'shift_id', 'employee_code', 'name', 'email', 'phone', 'preferred_language', 'designation', 'department',
        'address', 'date_of_birth', 'joining_date', 'emergency_contact', 'bank_account', 'bank_ifsc', 'photo_path',
        'status', 'location_consent_at',
    ];

    protected $casts = [
        'date_of_birth' => 'date:Y-m-d',
        'joining_date' => 'date:Y-m-d',
        'location_consent_at' => 'datetime',
    ];

    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function shift(): BelongsTo { return $this->belongsTo(Shift::class); }
    public function attendance(): HasMany { return $this->hasMany(Attendance::class); }
    public function advances(): HasMany { return $this->hasMany(EmployeeAdvance::class); }
    public function payments(): HasMany { return $this->hasMany(EmployeePayment::class); }
    public function payrolls(): HasMany { return $this->hasMany(Payroll::class); }
    public function salaryStructures(): HasMany { return $this->hasMany(SalaryStructure::class); }

    public function salary(): HasOne
    {
        return $this->hasOne(SalaryStructure::class)->where('is_current', true)->latestOfMany('effective_from');
    }

    public function assignments(): HasMany { return $this->hasMany(SiteAssignment::class); }

    public function activeAssignment(): HasOne
    {
        return $this->hasOne(SiteAssignment::class)->where('is_active', true)->latestOfMany();
    }

    public function sites(): BelongsToMany
    {
        return $this->belongsToMany(Site::class, 'site_assignments')
            ->withPivot(['assigned_from', 'assigned_to', 'is_active'])
            ->withTimestamps();
    }

    public function outstandingAdvance(): float
    {
        return (float) $this->advances()->where('status', '!=', 'recovered')
            ->selectRaw('COALESCE(SUM(amount - recovered_amount),0) as bal')->value('bal');
    }
}
