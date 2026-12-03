<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\SystemSetting;
use App\Services\AuditLogger;
use Illuminate\Http\Request;

class PlatformAuditController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(
            AuditLog::with(['user:id,name,email', 'company:id,name'])
                ->when($request->query('company_id'), fn ($q, $c) => $q->where('company_id', $c))
                ->when($request->query('action'), fn ($q, $a) => $q->where('action', 'like', "$a%"))
                ->latest('created_at')->paginate($this->perPage($request))
        );
    }

    public function settings()
    {
        return response()->json(SystemSetting::all_() + ['logo_url' => SystemSetting::branding()['logo_url']]);
    }

    /** Upload the application logo (PNG/JPG/WebP; SVG not accepted to avoid script injection). */
    public function uploadLogo(Request $request)
    {
        $request->validate(['logo' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=4000,max_height=4000']]);
        $old = SystemSetting::all_()['platform_logo'];
        $path = $request->file('logo')->store('branding', 'public');
        SystemSetting::put('platform_logo', $path);
        if ($old) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($old);
        }
        AuditLogger::log('system.logo_updated', null, null, ['path' => $path]);

        return response()->json(SystemSetting::branding());
    }

    public function removeLogo()
    {
        if ($old = SystemSetting::all_()['platform_logo']) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete($old);
        }
        SystemSetting::put('platform_logo', null);
        AuditLogger::log('system.logo_removed');

        return response()->json(SystemSetting::branding());
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'platform_name' => ['required', 'string', 'max:80'],
            'support_email' => ['required', 'email'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:90'],
            'default_plan' => ['nullable', 'string', 'max:80'],
            'allow_registrations' => ['boolean'],
            'maintenance_message' => ['nullable', 'string', 'max:255'],
        ]);
        foreach ($data as $k => $v) {
            SystemSetting::put($k, $v);
        }
        AuditLogger::log('system.settings_updated', null, null, $data);

        return $this->settings();
    }
}
