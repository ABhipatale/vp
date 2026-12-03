<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsappMessage extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'employee_id', 'payroll_id', 'to_phone', 'language', 'body', 'mode', 'status', 'provider_message_id', 'error', 'period_start', 'period_end', 'created_by'];

    protected $casts = ['period_start' => 'date:Y-m-d', 'period_end' => 'date:Y-m-d'];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
}
