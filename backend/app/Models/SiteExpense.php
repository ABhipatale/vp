<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SiteExpense extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'site_id', 'category', 'amount', 'expense_date', 'vendor', 'description', 'reference', 'receipt_path', 'created_by'];

    protected $casts = ['expense_date' => 'date:Y-m-d', 'amount' => 'float'];

    public function site(): BelongsTo { return $this->belongsTo(Site::class); }
}
