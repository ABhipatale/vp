<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Site extends Model
{
    use BelongsToCompany, SoftDeletes;

    protected $fillable = [
        'company_id', 'project_id', 'name', 'code', 'address', 'latitude', 'longitude', 'geofence_radius_m',
        'client_name', 'client_phone', 'client_email', 'budget', 'contract_value', 'start_date', 'end_date', 'status', 'notes',
    ];

    protected $casts = [
        'latitude' => 'float',
        'longitude' => 'float',
        'budget' => 'float',
        'contract_value' => 'float',
        'start_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
    ];

    public function project(): BelongsTo { return $this->belongsTo(Project::class); }
    public function expenses(): HasMany { return $this->hasMany(SiteExpense::class); }
    public function clientPayments(): HasMany { return $this->hasMany(ClientPayment::class); }
    public function attendance(): HasMany { return $this->hasMany(Attendance::class); }
    public function assignments(): HasMany { return $this->hasMany(SiteAssignment::class); }

    public function employees(): BelongsToMany
    {
        return $this->belongsToMany(Employee::class, 'site_assignments')
            ->withPivot(['id', 'assigned_from', 'assigned_to', 'is_active'])
            ->wherePivot('is_active', true)
            ->withTimestamps();
    }

    public function hasGeofence(): bool
    {
        return $this->latitude !== null && $this->longitude !== null;
    }
}
