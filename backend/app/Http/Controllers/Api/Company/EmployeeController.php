<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Employee;
use App\Models\Role;
use App\Models\SalaryStructure;
use App\Models\SiteAssignment;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\PlanLimits;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class EmployeeController extends Controller
{
    public function index(Request $request)
    {
        $q = Employee::with(['salary', 'activeAssignment.site:id,name', 'user:id,email,is_active,last_login_at', 'shift:id,name'])
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($q) => $q->where('name', 'like', "%$s%")
                ->orWhere('employee_code', 'like', "%$s%")->orWhere('phone', 'like', "%$s%")->orWhere('designation', 'like', "%$s%")))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('site_id'), fn ($q, $s) => $q->whereHas('activeAssignment', fn ($a) => $a->where('site_id', $s)))
            ->when($request->query('department'), fn ($q, $d) => $q->where('department', $d))
            ->orderBy('name');

        return response()->json($q->paginate($this->perPage($request)));
    }

    public function store(Request $request)
    {
        $company = $this->company($request);
        PlanLimits::ensureCanAdd($company, 'employees');
        $data = $this->validated($request);
        $data += $request->validate([
            'wage_type' => ['required', Rule::in(['daily', 'monthly'])],
            'daily_rate' => ['required_if:wage_type,daily', 'nullable', 'numeric', 'min:0'],
            'monthly_salary' => ['required_if:wage_type,monthly', 'nullable', 'numeric', 'min:0'],
            'overtime_rate_per_hour' => ['nullable', 'numeric', 'min:0'],
            'paid_leaves_per_month' => ['nullable', 'integer', 'min:0', 'max:31'],
            'site_id' => ['nullable', Rule::exists('sites', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'create_login' => ['boolean'],
            'login_email' => ['required_if:create_login,true', 'nullable', 'email', 'unique:users,email'],
            'login_password' => ['required_if:create_login,true', 'nullable', Password::min(8)->letters()->numbers()],
        ]);

        $employee = DB::transaction(function () use ($data, $company, $request) {
            $employee = Employee::create(collect($data)->only((new Employee)->getFillable())->all());

            SalaryStructure::create([
                'employee_id' => $employee->id,
                'wage_type' => $data['wage_type'],
                'daily_rate' => $data['daily_rate'] ?? 0,
                'monthly_salary' => $data['monthly_salary'] ?? 0,
                'overtime_rate_per_hour' => $data['overtime_rate_per_hour'] ?? 0,
                'paid_leaves_per_month' => $data['paid_leaves_per_month'] ?? 0,
                'effective_from' => $data['joining_date'] ?? now()->toDateString(),
                'is_current' => true,
            ]);

            if (! empty($data['site_id'])) {
                SiteAssignment::create(['site_id' => $data['site_id'], 'employee_id' => $employee->id, 'assigned_from' => now()->toDateString(), 'is_active' => true]);
            }

            if (! empty($data['create_login'])) {
                $user = User::create([
                    'company_id' => $company->id,
                    'role_id' => Role::idFor(Role::EMPLOYEE),
                    'name' => $employee->name,
                    'email' => strtolower($data['login_email']),
                    'phone' => $employee->phone,
                    'password' => $data['login_password'],
                ]);
                $employee->update(['user_id' => $user->id]);
            }

            AuditLogger::log('employee.created', $employee, null, ['name' => $employee->name, 'code' => $employee->employee_code]);

            return $employee;
        });

        return response()->json($employee->load('salary', 'activeAssignment.site', 'user'), 201);
    }

    public function show(Request $request, Employee $employee)
    {
        $employee->load(['salary', 'salaryStructures' => fn ($q) => $q->latest('effective_from'), 'activeAssignment.site', 'assignments.site:id,name', 'user:id,email,is_active,last_login_at', 'shift']);
        $monthStart = now($this->company($request)->timezone)->startOfMonth()->toDateString();
        $month = Attendance::where('employee_id', $employee->id)->whereDate('date', '>=', $monthStart)->get();

        return response()->json([
            'employee' => $employee,
            'summary' => [
                'days_present' => $month->whereIn('status', ['present', 'late', 'overtime'])->count(),
                'half_days' => $month->where('status', 'half_day')->count(),
                'absent' => $month->where('status', 'absent')->count(),
                'late' => $month->where('late_minutes', '>', 0)->count(),
                'hours' => round($month->sum('worked_minutes') / 60, 1),
                'overtime_hours' => round($month->sum('overtime_minutes') / 60, 1),
                'earned_mtd' => round($month->where('approval_status', 'approved')->sum('labour_cost'), 2),
                'outstanding_advance' => $employee->outstandingAdvance(),
            ],
        ]);
    }

    public function update(Request $request, Employee $employee)
    {
        $data = $this->validated($request, $employee);
        $employee->fill($data);
        AuditLogger::changes('employee.updated', $employee);
        $employee->save();
        if ($employee->user && $employee->wasChanged('status')) {
            $employee->user->update(['is_active' => $employee->status === 'active']);
            if ($employee->status !== 'active') {
                $employee->user->tokens()->delete();
            }
        }

        return response()->json($employee->load('salary', 'activeAssignment.site', 'user'));
    }

    public function destroy(Employee $employee)
    {
        AuditLogger::log('employee.deleted', $employee, ['name' => $employee->name]);
        $employee->user?->tokens()->delete();
        $employee->user?->update(['is_active' => false]);
        $employee->update(['status' => 'terminated']);
        $employee->delete();

        return response()->json(['message' => __('Employee removed')]);
    }

    /** Set a new salary structure (keeps history). */
    public function salary(Request $request, Employee $employee)
    {
        $data = $request->validate([
            'wage_type' => ['required', Rule::in(['daily', 'monthly'])],
            'daily_rate' => ['required_if:wage_type,daily', 'nullable', 'numeric', 'min:0'],
            'monthly_salary' => ['required_if:wage_type,monthly', 'nullable', 'numeric', 'min:0'],
            'overtime_rate_per_hour' => ['nullable', 'numeric', 'min:0'],
            'paid_leaves_per_month' => ['nullable', 'integer', 'min:0', 'max:31'],
            'effective_from' => ['required', 'date'],
            // Re-cost days from this date that are not in a finalized settlement (days with a manual wage override are kept)
            'recalculate_from' => ['nullable', 'date'],
        ]);
        $result = ['days_updated' => 0, 'amount_change' => 0, 'drafts_recalculated' => 0];
        DB::transaction(function () use ($employee, $data, $request, &$result) {
            $old = $employee->salary;
            SalaryStructure::where('employee_id', $employee->id)->update(['is_current' => false]);
            $new = SalaryStructure::create($data + ['employee_id' => $employee->id, 'is_current' => true,
                'daily_rate' => $data['daily_rate'] ?? 0, 'monthly_salary' => $data['monthly_salary'] ?? 0,
                'overtime_rate_per_hour' => $data['overtime_rate_per_hour'] ?? 0, 'paid_leaves_per_month' => $data['paid_leaves_per_month'] ?? 0]);
            AuditLogger::log('employee.salary_changed', $employee, $old?->only(['wage_type', 'daily_rate', 'monthly_salary']), $new->only(['wage_type', 'daily_rate', 'monthly_salary']));

            if (! empty($data['recalculate_from'])) {
                $company = $this->company($request);
                [$result['days_updated'], $result['amount_change']] = \App\Services\AttendanceService::for($company)->repriceUnsettled($employee->fresh(), $data['recalculate_from']);
                // Draft settlements that include those days are recalculated with the new figures
                $payrollService = \App\Services\PayrollService::for($company);
                \App\Models\Payroll::where('employee_id', $employee->id)->where('status', 'draft')->whereDate('period_end', '>=', $data['recalculate_from'])->get()
                    ->each(function ($p) use ($payrollService, $employee, &$result) {
                        $payrollService->calculateRange($employee->fresh('salary'), $p->period_start->toDateString(), $p->period_end->toDateString());
                        $result['drafts_recalculated']++;
                    });
                AuditLogger::log('employee.salary_recalculated', $employee, null, ['from' => $data['recalculate_from']] + $result);
            }
        });

        return response()->json($employee->fresh()->load('salary', 'salaryStructures')->setAttribute('recalculation', $result));
    }

    /** Create or reset the employee's login. */
    public function account(Request $request, Employee $employee)
    {
        $data = $request->validate([
            'email' => ['required', 'email', Rule::unique('users', 'email')->ignore($employee->user_id)],
            'password' => ['required', Password::min(8)->letters()->numbers()],
            'is_active' => ['boolean'],
        ]);
        $company = $this->company($request);
        if ($employee->user) {
            $employee->user->update(['email' => strtolower($data['email']), 'password' => $data['password'], 'is_active' => $data['is_active'] ?? true]);
            $employee->user->tokens()->delete();
        } else {
            $user = User::create([
                'company_id' => $company->id, 'role_id' => Role::idFor(Role::EMPLOYEE), 'name' => $employee->name,
                'email' => strtolower($data['email']), 'phone' => $employee->phone, 'password' => $data['password'],
                'is_active' => $data['is_active'] ?? true,
            ]);
            $employee->update(['user_id' => $user->id]);
        }
        AuditLogger::log('employee.account_updated', $employee, null, ['email' => $data['email']]);

        return response()->json($employee->fresh('user'));
    }

    /** Assign the employee to a site (ends previous assignment). */
    public function assign(Request $request, Employee $employee)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'site_id' => ['required', Rule::exists('sites', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'assigned_from' => ['nullable', 'date'],
        ]);
        DB::transaction(function () use ($employee, $data) {
            SiteAssignment::where('employee_id', $employee->id)->where('is_active', true)
                ->update(['is_active' => false, 'assigned_to' => now()->toDateString()]);
            SiteAssignment::create(['site_id' => $data['site_id'], 'employee_id' => $employee->id, 'assigned_from' => $data['assigned_from'] ?? now()->toDateString(), 'is_active' => true]);
        });
        AuditLogger::log('employee.assigned', $employee, null, $data);

        return response()->json($employee->fresh()->load('activeAssignment.site'));
    }

    private function validated(Request $request, ?Employee $employee = null): array
    {
        $companyId = $this->company($request)->id;

        return $request->validate([
            'employee_code' => ['required', 'string', 'max:40', Rule::unique('employees')->where('company_id', $companyId)->ignore($employee?->id)],
            'name' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'preferred_language' => ['nullable', Rule::in(['en', 'hi', 'mr'])],
            'designation' => ['nullable', 'string', 'max:80'],
            'department' => ['nullable', 'string', 'max:80'],
            'address' => ['nullable', 'string', 'max:255'],
            'date_of_birth' => ['nullable', 'date', 'before:today'],
            'joining_date' => ['nullable', 'date'],
            'emergency_contact' => ['nullable', 'string', 'max:120'],
            'bank_account' => ['nullable', 'string', 'max:40'],
            'bank_ifsc' => ['nullable', 'string', 'max:20'],
            'shift_id' => ['nullable', Rule::exists('shifts', 'id')->where('company_id', $companyId)],
            'status' => ['nullable', Rule::in(['active', 'inactive', 'terminated'])],
        ]);
    }
}
