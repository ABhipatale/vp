<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Subscription extends Model
{
    protected $fillable = ['company_id', 'plan_id', 'status', 'billing_cycle', 'amount', 'starts_at', 'ends_at', 'paid_at', 'payment_reference'];

    protected $casts = [
        'starts_at' => 'date',
        'ends_at' => 'date',
        'paid_at' => 'datetime',
        'amount' => 'decimal:2',
    ];

    public function company(): BelongsTo { return $this->belongsTo(Company::class); }
    public function plan(): BelongsTo { return $this->belongsTo(Plan::class); }
}
