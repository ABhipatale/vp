<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Plan;
use App\Models\Role;
use App\Models\Shift;
use App\Models\Subscription;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class CompanyController extends Controller
{
    public function index(Request $request)
    {
        $companies = Company::query()
            ->withCount(['employees' => fn ($q) => $q->where('status', 'active'), 'sites', 'users'])
            ->with('currentSubscription.plan:id,name')
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($q) => $q->where('name', 'like', "%$s%")->orWhere('email', 'like', "%$s%")))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->orderBy(in_array($request->query('sort'), ['name', 'created_at', 'status', 'employees_count', 'sites_count'], true) ? $request->query('sort') : 'created_at',
                $request->query('dir', 'desc') === 'asc' ? 'asc' : 'desc')
            ->paginate($this->perPage($request));

        return response()->json($companies);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:255'],
            'gst_number' => ['nullable', 'string', 'max:30'],
            'timezone' => ['nullable', 'timezone'],
            'currency' => ['nullable', 'string', 'size:3'],
            'plan_id' => ['required', 'exists:plans,id'],
            'subscription_status' => ['nullable', Rule::in(['trial', 'active'])],
            'billing_cycle' => ['nullable', Rule::in(['monthly', 'yearly'])],
            'admin_name' => ['required', 'string', 'max:120'],
            'admin_email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'admin_password' => ['required', Password::min(8)->letters()->numbers()],
        ]);

        $company = DB::transaction(function () use ($data) {
            $company = Company::create([
                'name' => $data['name'],
                'slug' => Str::slug($data['name']).'-'.Str::lower(Str::random(5)),
                'email' => $data['email'] ?? $data['admin_email'],
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'gst_number' => $data['gst_number'] ?? null,
                'timezone' => $data['timezone'] ?? 'Asia/Kolkata',
                'currency' => strtoupper($data['currency'] ?? 'INR'),
                'status' => 'active',
                'settings' => Company::DEFAULT_SETTINGS,
            ]);

            User::create([
                'company_id' => $company->id,
                'role_id' => Role::idFor(Role::COMPANY_ADMIN),
                'name' => $data['admin_name'],
                'email' => strtolower($data['admin_email']),
                'password' => $data['admin_password'],
            ]);

            Shift::create([
                'company_id' => $company->id, 'name' => 'General', 'start_time' => '09:00', 'end_time' => '18:00',
                'grace_minutes' => 15, 'half_day_minutes' => 240, 'full_day_minutes' => 480, 'overtime_after_minutes' => 540, 'is_default' => true,
            ]);

            $plan = Plan::find($data['plan_id']);
            $status = $data['subscription_status'] ?? 'trial';
            $cycle = $data['billing_cycle'] ?? 'monthly';
            Subscription::create([
                'company_id' => $company->id,
                'plan_id' => $plan->id,
                'status' => $status,
                'billing_cycle' => $cycle,
                'amount' => $cycle === 'yearly' ? $plan->price_yearly : $plan->price_monthly,
                'starts_at' => now()->toDateString(),
                'ends_at' => $status === 'trial'
                    ? now()->addDays((int) SystemSetting::all_()['trial_days'])->toDateString()
                    : ($cycle === 'yearly' ? now()->addYear() : now()->addMonth())->toDateString(),
                'paid_at' => $status === 'active' ? now() : null,
            ]);

            AuditLogger::log('company.created', $company, null, ['name' => $company->name], $company->id);

            return $company;
        });

        return response()->json($company->load('currentSubscription.plan'), 201);
    }

    public function show(Company $company)
    {
        $company->loadCount(['employees' => fn ($q) => $q->where('status', 'active'), 'sites', 'users'])
            ->load(['subscriptions.plan', 'users' => fn ($q) => $q->with('role')->whereHas('role', fn ($r) => $r->where('slug', Role::COMPANY_ADMIN))]);

        $company->setAttribute('attendance_last_30', \App\Models\Attendance::where('company_id', $company->id)
            ->where('date', '>=', now()->subDays(29)->toDateString())->whereNotNull('punch_in_at')
            ->selectRaw('date, COUNT(*) as total')->groupBy('date')->orderBy('date')->get()
            ->map(fn ($r) => ['date' => $r->date->format('Y-m-d'), 'total' => $r->total]));

        return response()->json($company);
    }

    public function update(Request $request, Company $company)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:255'],
            'gst_number' => ['nullable', 'string', 'max:30'],
            'timezone' => ['nullable', 'timezone'],
            'currency' => ['nullable', 'string', 'size:3'],
        ]);
        $company->fill($data);
        AuditLogger::changes('company.updated', $company);
        $company->save();

        return response()->json($company);
    }

    public function updateStatus(Request $request, Company $company)
    {
        $data = $request->validate(['status' => ['required', Rule::in(['active', 'suspended', 'inactive'])], 'reason' => ['nullable', 'string', 'max:255']]);
        $old = $company->status;
        $company->update(['status' => $data['status']]);

        if ($data['status'] !== 'active') {
            // Immediately sign out every user of the company.
            \Laravel\Sanctum\PersonalAccessToken::whereIn('tokenable_id', $company->users()->pluck('id'))
                ->where('tokenable_type', User::class)->delete();
        }
        AuditLogger::log('company.status_changed', $company, ['status' => $old], ['status' => $data['status'], 'reason' => $data['reason'] ?? null], $company->id);

        return response()->json($company);
    }

    public function destroy(Company $company)
    {
        $company->update(['status' => 'inactive']);
        $company->delete(); // soft delete keeps data recoverable
        AuditLogger::log('company.deleted', $company, null, null, $company->id);

        return response()->json(['message' => __('Company archived')]);
    }
}
