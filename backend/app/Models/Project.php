<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Project extends Model
{
    use BelongsToCompany, SoftDeletes;

    protected $fillable = ['company_id', 'name', 'client_name', 'description', 'contract_value', 'status'];

    protected $casts = ['contract_value' => 'float'];

    public function sites(): HasMany { return $this->hasMany(Site::class); }
}
