<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EmployeeAdvance extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'employee_id', 'site_id', 'amount', 'recovered_amount', 'given_on', 'payment_method', 'reference', 'notes', 'status', 'created_by'];

    protected $casts = ['given_on' => 'date:Y-m-d', 'amount' => 'float', 'recovered_amount' => 'float'];

    protected $appends = ['balance'];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
    public function site(): BelongsTo { return $this->belongsTo(Site::class); }
    public function recoveries(): HasMany { return $this->hasMany(AdvanceRecovery::class); }

    public function getBalanceAttribute(): float
    {
        return round($this->amount - $this->recovered_amount, 2);
    }

    public function refreshStatus(): void
    {
        $this->status = $this->recovered_amount <= 0 ? 'outstanding'
            : ($this->recovered_amount + 0.001 >= $this->amount ? 'recovered' : 'partially_recovered');
    }
}
