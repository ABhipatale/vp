<?php

namespace App\Http\Controllers\Api\Employee;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceCorrection;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\Payroll;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\Notifier;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EmployeeAppController extends Controller
{
    private function employee(Request $request): Employee
    {
        $employee = Employee::with(['salary', 'activeAssignment.site', 'shift'])->where('user_id', $request->user()->id)->first();
        abort_unless($employee, 403, __('No employee profile is linked to this account.'));

        return $employee;
    }

    public function dashboard(Request $request)
    {
        $company = $this->company($request);
        $employee = $this->employee($request);
        $service = AttendanceService::for($company);
        $now = $service->now();
        $monthStart = $now->copy()->startOfMonth()->toDateString();

        $today = Attendance::where('employee_id', $employee->id)->whereDate('date', $now->toDateString())->first();
        $open = Attendance::where('employee_id', $employee->id)->whereNotNull('punch_in_at')->whereNull('punch_out_at')->latest('date')->first();
        $month = Attendance::where('employee_id', $employee->id)->whereDate('date', '>=', $monthStart)->get();
        $site = $employee->activeAssignment?->site;
        $shift = $service->shiftFor($employee);

        $week = collect(range(6, 0))->map(function ($i) use ($now, $employee) {
            $d = $now->copy()->subDays($i)->toDateString();
            $a = Attendance::where('employee_id', $employee->id)->whereDate('date', $d)->first();

            return ['date' => $d, 'hours' => $a ? round($a->worked_minutes / 60, 1) : 0, 'status' => $a?->status];
        });

        return response()->json([
            'employee' => $employee->only(['id', 'name', 'employee_code', 'designation', 'department', 'phone', 'location_consent_at']),
            'server_time' => $now->toIso8601String(),
            'timezone' => $company->timezone,
            'today' => $today,
            'open_session' => $open,
            'site' => $site ? $site->only(['id', 'name', 'address', 'latitude', 'longitude', 'geofence_radius_m', 'client_name']) : null,
            'shift' => ['name' => $shift->name ?? 'General', 'start_time' => substr($shift->start_time, 0, 5), 'end_time' => substr($shift->end_time, 0, 5), 'grace_minutes' => $shift->grace_minutes],
            'month' => [
                'present' => $month->whereIn('status', ['present', 'late', 'overtime'])->count(),
                'half_day' => $month->where('status', 'half_day')->count(),
                'absent' => $month->where('status', 'absent')->count(),
                'late' => $month->where('late_minutes', '>', 0)->count(),
                'leave' => $month->where('status', 'on_leave')->count(),
                'hours' => round($month->sum('worked_minutes') / 60, 1),
                'overtime_hours' => round($month->sum('overtime_minutes') / 60, 1),
                'days_worked' => $month->where('approval_status', 'approved')->sum('day_fraction'),
                'earned' => round($month->where('approval_status', 'approved')->sum('labour_cost'), 2),
            ],
            'week' => $week,
            'outstanding_advance' => $employee->outstandingAdvance(),
            'wages' => [
                'rate' => $employee->salary ? $service->perDayRate($employee->salary->wage_type, (float) $employee->salary->daily_rate, (float) $employee->salary->monthly_salary) : 0,
                'wage_type' => $employee->salary?->wage_type,
                'today' => \App\Services\WageStats::today($company, $now->toDateString(), $employee->id),
                'unpaid' => \App\Services\WageStats::unpaid($company, $employee->id),
                'last_settled_to' => \App\Services\WageStats::lastSettledTo($employee),
            ],
            'tracking' => [
                'enabled' => (bool) $company->setting('location_tracking_enabled'),
                'interval_minutes' => (int) $company->setting('tracking_interval_minutes'),
                'consented' => (bool) $employee->location_consent_at,
            ],
            'geofence_mode' => $company->setting('geofence_mode'),
            'punch_requires_approval' => (bool) $company->setting('punch_requires_approval'),
            'max_gps_accuracy_m' => (int) $company->setting('max_gps_accuracy_m'),
        ]);
    }

    public function punchIn(Request $request)
    {
        $data = $this->gps($request);
        $employee = $this->employee($request);
        $service = AttendanceService::for($this->company($request));
        $attendance = $service->punchIn($employee, $data, $request);

        return response()->json([
            'message' => match ($service->reviewReason) {
                'outside', 'outside_accuracy' => __('Punched in outside the site area — sent for approval.'),
                'accuracy' => __('Punched in with weak GPS — sent to your admin for approval.'),
                default => __('Punched in successfully.'),
            },
            'review_reason' => $service->reviewReason,
            'attendance' => $attendance,
        ]);
    }

    public function punchOut(Request $request)
    {
        $data = $this->gps($request);
        $employee = $this->employee($request);
        $service = AttendanceService::for($this->company($request));
        $attendance = $service->punchOut($employee, $data, $request);
        $message = __('Punched out. You worked :hours h :minutes m today.', ['hours' => intdiv($attendance->worked_minutes, 60), 'minutes' => $attendance->worked_minutes % 60]);
        if ($service->reviewReason) {
            $message .= ' '.__('Sent to your admin for approval.');
        }

        return response()->json([
            'message' => $message,
            'review_reason' => $service->reviewReason,
            'attendance' => $attendance,
        ]);
    }

    public function ping(Request $request)
    {
        $data = $this->gps($request);
        $company = $this->company($request);
        if (! $company->setting('location_tracking_enabled')) {
            return response()->json(['recorded' => false, 'reason' => 'tracking_disabled']);
        }
        $loc = AttendanceService::for($company)->ping($this->employee($request), $data, $request);

        return response()->json(['recorded' => (bool) $loc]);
    }

    public function consent(Request $request)
    {
        $data = $request->validate(['consent' => ['required', 'boolean']]);
        $employee = $this->employee($request);
        $employee->update(['location_consent_at' => $data['consent'] ? now() : null]);
        AuditLogger::log($data['consent'] ? 'employee.location_consent_given' : 'employee.location_consent_withdrawn', $employee);

        return response()->json(['location_consent_at' => $employee->location_consent_at]);
    }

    public function attendance(Request $request)
    {
        $employee = $this->employee($request);
        $month = $request->validate(['month' => ['nullable', 'date_format:Y-m']])['month'] ?? now($this->company($request)->timezone)->format('Y-m');
        $start = Carbon::parse("$month-01");

        $rows = Attendance::with('site:id,name')->where('employee_id', $employee->id)
            ->whereBetween('date', [$start->toDateString(), $start->copy()->endOfMonth()->toDateString()])
            ->orderByDesc('date')->get();

        return response()->json([
            'month' => $month,
            'data' => $rows,
            'holidays' => Holiday::whereBetween('date', [$start->toDateString(), $start->copy()->endOfMonth()->toDateString()])->get(['date', 'name']),
            'summary' => [
                'present' => $rows->whereIn('status', ['present', 'late', 'overtime'])->count(),
                'half_day' => $rows->where('status', 'half_day')->count(),
                'absent' => $rows->where('status', 'absent')->count(),
                'leave' => $rows->where('status', 'on_leave')->count(),
                'hours' => round($rows->sum('worked_minutes') / 60, 1),
                'overtime_hours' => round($rows->sum('overtime_minutes') / 60, 1),
            ],
        ]);
    }

    public function payslips(Request $request)
    {
        $employee = $this->employee($request);

        return response()->json([
            'salary' => $employee->salary?->only(['wage_type', 'daily_rate', 'monthly_salary', 'overtime_rate_per_hour', 'paid_leaves_per_month', 'effective_from']),
            'data' => Payroll::with('items', 'payments')->where('employee_id', $employee->id)->where('status', '!=', 'draft')->orderByDesc('month')->get(),
        ]);
    }

    public function advances(Request $request)
    {
        $employee = $this->employee($request);
        $advances = EmployeeAdvance::with('recoveries.payroll:id,month,period_start,period_end')->where('employee_id', $employee->id)->orderByDesc('given_on')->get();

        return response()->json([
            'data' => $advances,
            'totals' => [
                'given' => round($advances->sum('amount'), 2),
                'recovered' => round($advances->sum('recovered_amount'), 2),
                'outstanding' => round($advances->sum('balance'), 2),
            ],
        ]);
    }

    public function profile(Request $request)
    {
        $employee = $this->employee($request);

        return response()->json($employee->makeHidden(['bank_account'])->setAttribute('bank_account_masked', $employee->bank_account ? '•••• '.substr($employee->bank_account, -4) : null));
    }

    public function leaves(Request $request)
    {
        return response()->json(LeaveRequest::where('employee_id', $this->employee($request)->id)->latest()->limit(50)->get());
    }

    public function storeLeave(Request $request)
    {
        $employee = $this->employee($request);
        $data = $request->validate([
            'leave_type' => ['required', Rule::in(['paid', 'unpaid', 'sick', 'casual'])],
            'from_date' => ['required', 'date'],
            'to_date' => ['required', 'date', 'after_or_equal:from_date'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $overlap = LeaveRequest::where('employee_id', $employee->id)->whereIn('status', ['pending', 'approved'])
            ->whereDate('from_date', '<=', $data['to_date'])->whereDate('to_date', '>=', $data['from_date'])->exists();
        if ($overlap) {
            throw ValidationException::withMessages(['from_date' => __('You already have a leave request for these dates.')]);
        }
        $days = collect(CarbonPeriod::create($data['from_date'], $data['to_date']))->count();
        $leave = LeaveRequest::create($data + ['employee_id' => $employee->id, 'days' => $days, 'status' => 'pending']);
        Notifier::companyAdmins($employee->company_id, 'leave.requested', __(':name requested :days day(s) leave', ['name' => $employee->name, 'days' => $days]), $data['reason'], ['leave_id' => $leave->id]);

        return response()->json($leave, 201);
    }

    public function cancelLeave(Request $request, int $id)
    {
        $leave = LeaveRequest::where('employee_id', $this->employee($request)->id)->where('status', 'pending')->findOrFail($id);
        $leave->update(['status' => 'cancelled']);

        return response()->json($leave);
    }

    public function corrections(Request $request)
    {
        return response()->json(AttendanceCorrection::where('employee_id', $this->employee($request)->id)->latest()->limit(50)->get());
    }

    public function storeCorrection(Request $request)
    {
        $employee = $this->employee($request);
        $company = $this->company($request);
        $data = $request->validate([
            'date' => ['required', 'date', 'before_or_equal:today'],
            'punch_in_time' => ['nullable', 'date_format:H:i'],
            'punch_out_time' => ['nullable', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        if (empty($data['punch_in_time']) && empty($data['punch_out_time'])) {
            throw ValidationException::withMessages(['punch_in_time' => __('Provide the correct punch-in and/or punch-out time.')]);
        }
        $attendance = Attendance::where('employee_id', $employee->id)->whereDate('date', $data['date'])->first();
        $toUtc = fn ($t) => $t ? Carbon::parse("{$data['date']} $t", $company->timezone)->utc() : null;
        $out = $toUtc($data['punch_out_time'] ?? null);
        $in = $toUtc($data['punch_in_time'] ?? null) ?? $attendance?->punch_in_at;
        if ($out && $in && $out->lessThanOrEqualTo($in)) {
            $out->addDay();
        }

        $correction = AttendanceCorrection::create([
            'employee_id' => $employee->id,
            'attendance_id' => $attendance?->id,
            'date' => $data['date'],
            'requested_punch_in_at' => $toUtc($data['punch_in_time'] ?? null),
            'requested_punch_out_at' => $out,
            'reason' => $data['reason'],
            'status' => 'pending',
            'requested_by' => $request->user()->id,
        ]);
        Notifier::companyAdmins($employee->company_id, 'correction.requested', __(':name requested an attendance correction', ['name' => $employee->name]), $data['reason'], ['correction_id' => $correction->id]);

        return response()->json($correction, 201);
    }

    private function gps(Request $request): array
    {
        $data = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
        $data['latitude'] = (float) $data['latitude'];
        $data['longitude'] = (float) $data['longitude'];
        $data['accuracy'] = isset($data['accuracy']) ? (float) $data['accuracy'] : null;

        return $data;
    }
}
