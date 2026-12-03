<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = ['company_id', 'role_id', 'name', 'email', 'phone', 'password', 'avatar_path', 'is_active', 'last_login_at'];

    protected $hidden = ['password', 'remember_token'];

    protected $with = ['role'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function role(): BelongsTo { return $this->belongsTo(Role::class); }
    public function company(): BelongsTo { return $this->belongsTo(Company::class); }
    public function employee(): HasOne { return $this->hasOne(Employee::class); }

    public function hasRole(string ...$slugs): bool
    {
        return in_array($this->role?->slug, $slugs, true);
    }

    public function isSuperAdmin(): bool { return $this->hasRole(Role::SUPER_ADMIN); }
    public function isCompanyAdmin(): bool { return $this->hasRole(Role::COMPANY_ADMIN); }
    public function isEmployee(): bool { return $this->hasRole(Role::EMPLOYEE); }
}
