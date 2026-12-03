<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;

class Holiday extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'date', 'name', 'is_paid'];

    protected $casts = ['date' => 'date:Y-m-d', 'is_paid' => 'boolean'];
}
