<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Role extends Model
{
    public const SUPER_ADMIN = 'super_admin';
    public const COMPANY_ADMIN = 'company_admin';
    public const EMPLOYEE = 'employee';

    protected $fillable = ['slug', 'name'];

    public static function idFor(string $slug): int
    {
        return static::where('slug', $slug)->value('id');
    }
}
