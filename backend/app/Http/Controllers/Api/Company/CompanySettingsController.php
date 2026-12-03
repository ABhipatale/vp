<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class CompanySettingsController extends Controller
{
    public function show(Request $request)
    {
        $company = $this->company($request)->load('currentSubscription.plan');

        return response()->json([
            'company' => $company,
            'logo_url' => $company->logo_path ? asset('storage/'.$company->logo_path) : null,
            'settings' => $company->allSettings(),
            'whatsapp_token_set' => (bool) $company->whatsapp_token,
            'admins' => User::where('company_id', $company->id)->where('role_id', Role::idFor(Role::COMPANY_ADMIN))->get(['id', 'name', 'email', 'is_active', 'last_login_at']),
        ]);
    }

    public function update(Request $request)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['nullable', 'email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:255'],
            'gst_number' => ['nullable', 'string', 'max:30'],
            'timezone' => ['required', 'timezone'],
            'currency' => ['required', 'string', 'size:3'],
            'logo' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'settings' => ['nullable', 'array'],
            'settings.working_days_per_month' => ['integer', 'min:1', 'max:31'],
            'settings.weekly_off' => ['array'],
            'settings.weekly_off.*' => ['integer', 'between:0,6'],
            'settings.geofence_mode' => [Rule::in(['flag', 'strict'])],
            'settings.punch_requires_approval' => ['boolean'],
            'settings.whatsapp_language' => [Rule::in(['en', 'hi', 'mr'])],
            'settings.whatsapp_mode' => [Rule::in(['link', 'api'])],
            'settings.whatsapp_phone_number_id' => ['nullable', 'string', 'max:40', 'regex:/^[0-9]*$/'],
            'settings.whatsapp_country_code' => ['string', 'max:4', 'regex:/^[0-9]+$/'],
            'settings.whatsapp_templates' => ['array'],
            'settings.whatsapp_templates.*' => ['nullable', 'string', 'max:1500'],
            'settings.whatsapp_api_templates' => ['array'],
            'settings.whatsapp_api_templates.*' => ['nullable', 'string', 'max:100', 'regex:/^[a-z0-9_]*$/'],
            'whatsapp_token' => ['nullable', 'string', 'max:700'],
            'clear_whatsapp_token' => ['boolean'],
            'settings.max_gps_accuracy_m' => ['integer', 'min:0', 'max:5000'],
            'settings.location_tracking_enabled' => ['boolean'],
            'settings.tracking_interval_minutes' => ['integer', 'min:5', 'max:120'],
            'settings.pay_holidays' => ['boolean'],
            'settings.overtime_multiplier' => ['numeric', 'min:1', 'max:5'],
            'settings.max_advance_deduction_percent' => ['integer', 'min:0', 'max:100'],
        ]);
        if ($request->hasFile('logo')) {
            $data['logo_path'] = $request->file('logo')->store('logos', 'public');
        }
        unset($data['logo']);
        // Write-only secret: empty = keep the current token; stored encrypted, never returned
        if (! empty($data['clear_whatsapp_token'])) {
            $data['whatsapp_token'] = null;
        } elseif (empty($data['whatsapp_token'])) {
            unset($data['whatsapp_token']);
        }
        unset($data['clear_whatsapp_token']);
        if (isset($data['settings'])) {
            $data['settings'] = array_merge($company->allSettings(), array_intersect_key($data['settings'], Company::DEFAULT_SETTINGS));
        }
        $company->fill($data);
        AuditLogger::changes('company.settings_updated', $company);
        $company->save();

        return $this->show($request);
    }

    public function storeAdmin(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'password' => ['required', Password::min(8)->letters()->numbers()],
        ]);
        $user = User::create($data + ['company_id' => $this->company($request)->id, 'role_id' => Role::idFor(Role::COMPANY_ADMIN)]);
        AuditLogger::log('company.admin_created', $user, null, ['email' => $user->email]);

        return response()->json($user, 201);
    }

    public function toggleAdmin(Request $request, int $id)
    {
        $user = User::where('company_id', $this->company($request)->id)->where('role_id', Role::idFor(Role::COMPANY_ADMIN))->findOrFail($id);
        abort_if($user->id === $request->user()->id, 422, __('You cannot disable your own account.'));
        $user->update(['is_active' => ! $user->is_active]);
        if (! $user->is_active) {
            $user->tokens()->delete();
        }
        AuditLogger::log('company.admin_toggled', $user, null, ['is_active' => $user->is_active]);

        return response()->json($user);
    }

    public function auditLogs(Request $request)
    {
        return response()->json(
            AuditLog::with('user:id,name')->where('company_id', $this->company($request)->id)
                ->when($request->query('action'), fn ($q, $a) => $q->where('action', 'like', "$a%"))
                ->latest('created_at')->paginate($this->perPage($request))
        );
    }
}
