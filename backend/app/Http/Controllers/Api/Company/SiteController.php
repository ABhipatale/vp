<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Employee;
use App\Models\Site;
use App\Models\SiteAssignment;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\SiteFinanceService;
use App\Support\PlanLimits;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SiteController extends Controller
{
    public function index(Request $request)
    {
        $sites = Site::with('project:id,name')
            ->withCount(['assignments as employees_count' => fn ($q) => $q->where('is_active', true)])
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($q) => $q->where('name', 'like', "%$s%")->orWhere('client_name', 'like', "%$s%")->orWhere('code', 'like', "%$s%")))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->orderByDesc('created_at')->paginate($this->perPage($request));

        $sites->getCollection()->transform(function ($site) {
            $site->setAttribute('finance', SiteFinanceService::summary($site));

            return $site;
        });

        return response()->json($sites);
    }

    public function store(Request $request)
    {
        PlanLimits::ensureCanAdd($this->company($request), 'sites');
        $site = Site::create($this->validated($request));
        AuditLogger::log('site.created', $site, null, ['name' => $site->name]);

        return response()->json($site, 201);
    }

    public function show(Request $request, Site $site)
    {
        $company = $this->company($request);
        $today = AttendanceService::for($company)->now()->toDateString();
        $site->load('project:id,name');

        return response()->json([
            'site' => $site,
            'finance' => SiteFinanceService::summary($site),
            'employees' => $site->employees()->with('salary')->get(['employees.id', 'employees.name', 'employees.employee_code', 'employees.designation', 'employees.phone', 'employees.status']),
            'today' => Attendance::with('employee:id,name,employee_code')->where('site_id', $site->id)->whereDate('date', $today)->get(),
        ]);
    }

    public function update(Request $request, Site $site)
    {
        $site->fill($this->validated($request));
        AuditLogger::changes('site.updated', $site);
        $site->save();

        return response()->json($site);
    }

    public function destroy(Site $site)
    {
        AuditLogger::log('site.deleted', $site, ['name' => $site->name]);
        SiteAssignment::where('site_id', $site->id)->update(['is_active' => false, 'assigned_to' => now()->toDateString()]);
        $site->delete();

        return response()->json(['message' => __('Site archived')]);
    }

    /** Assign one or many employees to this site. */
    public function assign(Request $request, Site $site)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'employee_ids' => ['required', 'array', 'min:1'],
            'employee_ids.*' => [Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
        ]);
        DB::transaction(function () use ($site, $data) {
            foreach ($data['employee_ids'] as $id) {
                $current = SiteAssignment::where('employee_id', $id)->where('is_active', true)->first();
                if ($current?->site_id === $site->id) {
                    continue;
                }
                $current?->update(['is_active' => false, 'assigned_to' => now()->toDateString()]);
                SiteAssignment::create(['site_id' => $site->id, 'employee_id' => $id, 'assigned_from' => now()->toDateString(), 'is_active' => true]);
            }
        });
        AuditLogger::log('site.employees_assigned', $site, null, $data);

        return response()->json(['message' => __('Employees assigned')]);
    }

    public function unassign(Site $site, Employee $employee)
    {
        SiteAssignment::where('site_id', $site->id)->where('employee_id', $employee->id)->where('is_active', true)
            ->update(['is_active' => false, 'assigned_to' => now()->toDateString()]);
        AuditLogger::log('site.employee_unassigned', $site, null, ['employee_id' => $employee->id]);

        return response()->json(['message' => __('Employee removed from site')]);
    }

    /** Site-wise cash: client received − wages paid − उचल − expenses = net balance. */
    public function cashflow(Request $request)
    {
        $data = $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date', 'after_or_equal:from'], 'site_id' => ['nullable', 'integer']]);

        return response()->json(SiteFinanceService::cashflow($this->company($request)->id, $data['from'] ?? null, $data['to'] ?? null, $data['site_id'] ?? null));
    }

    /** Full P&L: summary, employee-wise labour, time series, ledger. */
    public function finance(Request $request, Site $site)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'group' => ['nullable', Rule::in(['day', 'week', 'month'])],
        ]);
        $from = $data['from'] ?? ($site->start_date?->format('Y-m-d') ?? now()->subMonthsNoOverflow(5)->startOfMonth()->toDateString());
        $to = $data['to'] ?? now()->toDateString();

        return response()->json([
            'range' => compact('from', 'to'),
            'summary' => SiteFinanceService::summary($site, $from, $to),
            'lifetime' => SiteFinanceService::summary($site),
            'employee_labour' => SiteFinanceService::employeeLabour($site, $from, $to),
            'timeseries' => SiteFinanceService::timeseries($site, $from, $to, $data['group'] ?? 'month'),
            'cash' => SiteFinanceService::cashflow($site->company_id, $from, $to, $site->id)['rows'][0] ?? null,
        ]);
    }

    private function validated(Request $request): array
    {
        $companyId = $this->company($request)->id;

        return $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'project_id' => ['nullable', Rule::exists('projects', 'id')->where('company_id', $companyId)],
            'code' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            'geofence_radius_m' => ['required', 'integer', 'min:20', 'max:5000'],
            'client_name' => ['nullable', 'string', 'max:150'],
            'client_phone' => ['nullable', 'string', 'max:30'],
            'client_email' => ['nullable', 'email', 'max:150'],
            'budget' => ['nullable', 'numeric', 'min:0'],
            'contract_value' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'status' => ['required', Rule::in(['planning', 'active', 'on_hold', 'completed'])],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }
}
