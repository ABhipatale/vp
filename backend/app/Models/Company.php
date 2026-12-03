<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Company extends Model
{
    use SoftDeletes;

    public const DEFAULT_SETTINGS = [
        'working_days_per_month' => 26,
        'weekly_off' => [0],              // 0 = Sunday
        'geofence_mode' => 'flag',        // flag = allow (recorded), strict = reject outside the site
        'punch_requires_approval' => false, // false = direct punching; true = outside-site / weak-GPS punches wait for admin approval
        'max_gps_accuracy_m' => 150,
        'location_tracking_enabled' => false,
        // WhatsApp wage messages
        'whatsapp_language' => 'en',        // default message language: en | hi | mr
        'whatsapp_mode' => 'link',          // link = open WhatsApp (one tap) | api = automatic via WhatsApp Business API
        'whatsapp_phone_number_id' => '',
        'whatsapp_country_code' => '91',
        'whatsapp_templates' => [],         // optional custom text per language (placeholders like {name})
        'whatsapp_api_templates' => [],     // approved template name per language, for automatic sending
        'tracking_interval_minutes' => 15,
        'pay_holidays' => true,
        'overtime_multiplier' => 1.5,
        'max_advance_deduction_percent' => 100,
    ];

    protected $fillable = ['name', 'slug', 'email', 'phone', 'address', 'gst_number', 'logo_path', 'status', 'timezone', 'currency', 'settings', 'whatsapp_token'];

    protected $hidden = ['whatsapp_token'];

    protected $casts = ['settings' => 'array', 'whatsapp_token' => 'encrypted'];

    public function setting(string $key): mixed
    {
        return ($this->settings ?? [])[$key] ?? self::DEFAULT_SETTINGS[$key] ?? null;
    }

    public function allSettings(): array
    {
        return array_merge(self::DEFAULT_SETTINGS, $this->settings ?? []);
    }

    /** Logo as a data URI for PDFs (dompdf reads it without network access). */
    public function logoDataUri(): ?string
    {
        if (! $this->logo_path || ! \Illuminate\Support\Facades\Storage::disk('public')->exists($this->logo_path)) {
            return null;
        }
        $disk = \Illuminate\Support\Facades\Storage::disk('public');

        return 'data:'.$disk->mimeType($this->logo_path).';base64,'.base64_encode($disk->get($this->logo_path));
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function users(): HasMany { return $this->hasMany(User::class); }
    public function employees(): HasMany { return $this->hasMany(Employee::class); }
    public function sites(): HasMany { return $this->hasMany(Site::class); }
    public function subscriptions(): HasMany { return $this->hasMany(Subscription::class); }

    public function currentSubscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latestOfMany();
    }
}
