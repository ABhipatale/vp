<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClientPayment extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'site_id', 'amount', 'received_on', 'payment_type', 'payment_method', 'reference', 'notes', 'created_by'];

    protected $casts = ['received_on' => 'date:Y-m-d', 'amount' => 'float'];

    public function site(): BelongsTo { return $this->belongsTo(Site::class); }
}
