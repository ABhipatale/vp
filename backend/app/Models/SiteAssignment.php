<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SiteAssignment extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'site_id', 'employee_id', 'assigned_from', 'assigned_to', 'is_active'];

    protected $casts = ['assigned_from' => 'date:Y-m-d', 'assigned_to' => 'date:Y-m-d', 'is_active' => 'boolean'];

    public function site(): BelongsTo { return $this->belongsTo(Site::class); }
    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
}
