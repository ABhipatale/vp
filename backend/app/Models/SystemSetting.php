<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SystemSetting extends Model
{
    public const DEFAULTS = [
        'platform_name' => 'Workforce360',
        'support_email' => 'support@example.com',
        'trial_days' => 14,
        'default_plan' => 'starter',
        'allow_registrations' => false,
        'maintenance_message' => null,
        'platform_logo' => null,
    ];

    protected $fillable = ['key', 'value'];

    protected $casts = ['value' => 'json'];

    public static function all_(): array
    {
        return array_merge(self::DEFAULTS, static::query()->pluck('value', 'key')->all());
    }

    /** Public branding (shown on the login page before sign-in). */
    public static function branding(): array
    {
        $all = self::all_();

        return [
            'platform_name' => $all['platform_name'] ?: 'Workforce360',
            'logo_url' => $all['platform_logo'] ? asset('storage/'.$all['platform_logo']) : null,
        ];
    }

    public static function put(string $key, mixed $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }
}
