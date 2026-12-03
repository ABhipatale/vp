<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceLocation;
use App\Models\Employee;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\Notifier;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AttendanceController extends Controller
{
    public function index(Request $request)
    {
        $q = Attendance::with(['employee:id,name,employee_code,designation', 'site:id,name'])
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('date', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('date', '<=', $d))
            ->when($request->query('date'), fn ($q, $d) => $q->whereDate('date', $d))
            ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
            ->when($request->query('site_id'), fn ($q, $s) => $q->where('site_id', $s))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('approval_status'), fn ($q, $s) => $q->where('approval_status', $s))
            ->when($request->query('search'), fn ($q, $s) => $q->whereHas('employee', fn ($e) => $e->where('name', 'like', "%$s%")->orWhere('employee_code', 'like', "%$s%")))
            ->orderByDesc('date')->orderByDesc('punch_in_at');

        return response()->json($q->paginate($this->perPage($request)));
    }

    /** Today's live board: every active employee with their status. */
    public function live(Request $request)
    {
        $company = $this->company($request);
        $today = AttendanceService::for($company)->now()->toDateString();
        $rows = Attendance::with('site:id,name')->whereDate('date', $today)->get()->keyBy('employee_id');

        $employees = Employee::where('status', 'active')->with('activeAssignment.site:id,name')->orderBy('name')
            ->get(['id', 'name', 'employee_code', 'designation', 'photo_path'])
            ->map(function ($e) use ($rows) {
                $a = $rows[$e->id] ?? null;

                return [
                    'employee' => $e->only(['id', 'name', 'employee_code', 'designation']),
                    'assigned_site' => $e->activeAssignment?->site,
                    'attendance' => $a,
                    'state' => ! $a ? 'not_punched' : ($a->punch_in_at && ! $a->punch_out_at ? 'working' : ($a->punch_out_at ? 'completed' : $a->status)),
                ];
            });

        return response()->json(['date' => $today, 'data' => $employees]);
    }

    public function show(Attendance $attendance)
    {
        $attendance->load(['employee:id,name,employee_code,designation', 'site', 'shift']);

        return response()->json([
            'attendance' => $attendance,
            'locations' => AttendanceLocation::where('attendance_id', $attendance->id)->orderBy('recorded_at')->get(),
        ]);
    }

    /** Admin manual entry (e.g. employee had no phone). */
    public function store(Request $request)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'employee_id' => ['required', Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'date' => ['required', 'date', 'before_or_equal:today'],
            'site_id' => ['nullable', Rule::exists('sites', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'status' => ['required', Rule::in(['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday', 'overtime'])],
            'punch_in_time' => ['nullable', 'date_format:H:i'],
            'punch_out_time' => ['nullable', 'date_format:H:i', 'required_with:punch_in_time'],
            'notes' => ['required', 'string', 'max:255'],
            'overtime_hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'overtime_amount' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_override' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_note' => ['nullable', 'string', 'max:200'],
        ]);

        $exists = Attendance::where('employee_id', $data['employee_id'])->whereDate('date', $data['date'])->exists();
        if ($exists) {
            return response()->json(['message' => __('Attendance already exists for this date. Edit it instead.'), 'errors' => ['date' => [__('Attendance already exists for this date.')]]], 422);
        }

        $employee = Employee::with('salary', 'activeAssignment')->findOrFail($data['employee_id']);
        $attendance = new Attendance([
            'employee_id' => $employee->id,
            'date' => $data['date'],
            'site_id' => $data['site_id'] ?? $employee->activeAssignment?->site_id,
            'status' => $data['status'],
            'source' => 'manual',
            'approval_status' => 'approved',
            'notes' => $data['notes'],
        ]);
        $this->applyTimes($attendance, $company, $data, $employee);
        $this->applyWageFields($attendance, $request, $company, $employee);
        $attendance->save();
        AuditLogger::log('attendance.manual_created', $attendance, null, $attendance->only(['employee_id', 'date', 'status', 'punch_in_at', 'punch_out_at']));

        return response()->json($attendance->load('employee:id,name', 'site:id,name'), 201);
    }

    public function update(Request $request, Attendance $attendance)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'site_id' => ['nullable', Rule::exists('sites', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'status' => ['required', Rule::in(['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday', 'overtime'])],
            'punch_in_time' => ['nullable', 'date_format:H:i'],
            'punch_out_time' => ['nullable', 'date_format:H:i'],
            'notes' => ['required', 'string', 'max:255'],
            'overtime_hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'overtime_amount' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_override' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_note' => ['nullable', 'string', 'max:200'],
        ]);
        $this->guardNotSettled($attendance->employee_id, $attendance->date->format('Y-m-d'));
        $old = $attendance->only(['status', 'punch_in_at', 'punch_out_at', 'site_id', 'labour_cost']);
        $attendance->fill(['site_id' => $data['site_id'] ?? $attendance->site_id, 'status' => $data['status'], 'notes' => $data['notes']]);
        $this->applyTimes($attendance, $company, $data, $attendance->employee);
        $this->applyWageFields($attendance, $request, $company, $attendance->employee);
        $attendance->save();
        AuditLogger::log('attendance.edited', $attendance, $old, $attendance->only(['status', 'punch_in_at', 'punch_out_at', 'site_id', 'labour_cost']));

        return response()->json($attendance->load('employee:id,name', 'site:id,name'));
    }

    public function review(Request $request, Attendance $attendance)
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'rejected'])],
            'note' => ['nullable', 'string', 'max:255'],
        ]);
        $company = $this->company($request);
        $old = $attendance->approval_status;
        $attendance->approval_status = $data['decision'];
        if ($data['note']) {
            $attendance->notes = trim(($attendance->notes ? $attendance->notes.' | ' : '').'Review: '.$data['note']);
        }
        AttendanceService::for($company)->evaluate($attendance);
        if ($data['decision'] === 'rejected') {
            $attendance->labour_cost = 0;
        }
        $attendance->save();
        AuditLogger::log('attendance.'.$data['decision'], $attendance, ['approval_status' => $old], ['approval_status' => $data['decision'], 'note' => $data['note']]);

        if ($attendance->employee->user_id) {
            Notifier::user($attendance->employee->user_id, 'attendance.reviewed', __('Attendance for :date :decision', ['date' => $attendance->date->format('d/m/Y'), 'decision' => __($data['decision'])]), $data['note'], [], $company->id);
        }

        return response()->json($attendance);
    }

    public function bulkReview(Request $request)
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:200'],
            'ids.*' => ['integer'],
            'decision' => ['required', Rule::in(['approved', 'rejected'])],
        ]);
        $service = AttendanceService::for($this->company($request));
        $count = 0;
        Attendance::whereIn('id', $data['ids'])->where('approval_status', 'pending')->each(function ($a) use ($data, $service, &$count) {
            $a->approval_status = $data['decision'];
            $service->evaluate($a);
            if ($data['decision'] === 'rejected') {
                $a->labour_cost = 0;
            }
            $a->save();
            AuditLogger::log('attendance.'.$data['decision'], $a, ['approval_status' => 'pending'], ['approval_status' => $data['decision']]);
            $count++;
        });

        return response()->json(['message' => __(':count record(s) :decision', ['count' => $count, 'decision' => __($data['decision'])])]);
    }

    /** GPS trail for map view (by date). */
    public function locations(Request $request)
    {
        $date = $request->query('date', AttendanceService::for($this->company($request))->now()->toDateString());

        return response()->json(
            AttendanceLocation::with('employee:id,name,employee_code')
                ->whereHas('attendance', fn ($q) => $q->whereDate('date', $date))
                ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
                ->orderBy('recorded_at')->get()
        );
    }

    private function applyTimes(Attendance $attendance, $company, array $data, Employee $employee): void
    {
        $date = Carbon::parse($attendance->date)->format('Y-m-d');
        $service = AttendanceService::for($company);
        if (! empty($data['punch_in_time'])) {
            $attendance->punch_in_at = Carbon::parse("$date {$data['punch_in_time']}", $company->timezone)->utc();
            $attendance->punch_out_at = ! empty($data['punch_out_time'])
                ? tap(Carbon::parse("$date {$data['punch_out_time']}", $company->timezone), function ($out) use ($attendance) {
                    if ($out->lessThanOrEqualTo($attendance->punch_in_at)) {
                        $out->addDay();
                    }
                })->utc()
                : null;
            $attendance->setRelation('employee', $employee);
            if ($attendance->punch_out_at) {
                $service->evaluate($attendance);
            }
        } elseif (in_array($data['status'], ['present', 'late', 'overtime', 'half_day'])) {
            // Status-only entry: cost by status without times
            $attendance->punch_in_at = null;
            $attendance->punch_out_at = null;
            $fraction = $data['status'] === 'half_day' ? 0.5 : 1;
            $attendance->fill(['day_fraction' => $fraction, 'worked_minutes' => 0, 'late_minutes' => 0, 'early_leave_minutes' => 0]);
            $attendance->setRelation('employee', $employee);
            $service->recost($attendance);
        } else {
            $attendance->fill(['punch_in_at' => null, 'punch_out_at' => null]);
            $attendance->setRelation('employee', $employee);
            $service->evaluate($attendance);
        }
    }

    /** Overtime (hours → suggested pay, or an explicit amount) and a per-day wage override. Always re-costs the day. */
    private function applyWageFields(Attendance $attendance, Request $request, $company, Employee $employee): void
    {
        $service = AttendanceService::for($company);
        $attendance->setRelation('employee', $employee->loadMissing('salary'));

        if ($request->has('overtime_hours') || $request->has('overtime_amount')) {
            $hours = (float) $request->input('overtime_hours', 0);
            $attendance->overtime_minutes = (int) round($hours * 60);
            $attendance->overtime_amount = $request->filled('overtime_amount')
                ? round((float) $request->input('overtime_amount'), 2)
                : $service->overtimeForHours($employee, $hours);
        }
        if ($request->has('wage_override')) {
            $attendance->wage_override = $request->filled('wage_override') ? round((float) $request->input('wage_override'), 2) : null;
        }
        if ($request->has('wage_note')) {
            $attendance->wage_note = $request->input('wage_note') ?: null;
        }
        $service->recost($attendance);
    }

    private function guardNotSettled(int $employeeId, string $date): void
    {
        $p = \App\Models\Payroll::where('employee_id', $employeeId)->where('status', '!=', 'draft')
            ->whereDate('period_start', '<=', $date)->whereDate('period_end', '>=', $date)->first();
        if ($p) {
            throw \Illuminate\Validation\ValidationException::withMessages(['date' => __('This day is already in a finalized settlement (:from – :to). Reopen that settlement to change it.', [
                'from' => $p->period_start->format('d M'), 'to' => $p->period_end->format('d M Y'),
            ])]);
        }
    }

    /**
     * Quick per-day edit used from the हजेरी register: change status, override the day's wage, add overtime.
     * Creates the attendance record when the day has none.
     */
    public function adjust(Request $request)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'employee_id' => ['required', Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'date' => ['required', 'date', 'before_or_equal:today'],
            'status' => ['nullable', Rule::in(['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday'])],
            'overtime_hours' => ['nullable', 'numeric', 'min:0', 'max:24'],
            'overtime_amount' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_override' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'wage_note' => ['nullable', 'string', 'max:200'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
        $this->guardNotSettled($data['employee_id'], $data['date']);

        $employee = Employee::with('salary', 'activeAssignment')->findOrFail($data['employee_id']);
        $attendance = Attendance::where('employee_id', $employee->id)->whereDate('date', $data['date'])->first();
        $old = $attendance?->only(['status', 'overtime_amount', 'wage_override', 'labour_cost']);
        $isNew = ! $attendance;
        if ($isNew) {
            $attendance = new Attendance([
                'employee_id' => $employee->id, 'date' => $data['date'], 'site_id' => $employee->activeAssignment?->site_id,
                'status' => $data['status'] ?? 'present', 'source' => 'manual', 'approval_status' => 'approved',
            ]);
        }
        if (! empty($data['status'])) {
            $attendance->status = $data['status'];
            if (! $attendance->punch_in_at || $attendance->source === 'manual' || $isNew) {
                $attendance->day_fraction = match ($data['status']) { 'present', 'late' => 1, 'half_day' => 0.5, default => 0 };
            }
        } elseif ($isNew) {
            $attendance->day_fraction = 1;
        }
        $attendance->notes = trim(($attendance->notes ? $attendance->notes.' | ' : '').($data['notes'] ?? __('Adjusted by admin')));
        $this->applyWageFields($attendance, $request, $company, $employee);
        $attendance->save();
        AuditLogger::log('attendance.day_adjusted', $attendance, $old, $attendance->only(['status', 'overtime_amount', 'wage_override', 'labour_cost']));

        return response()->json($attendance->fresh(['employee:id,name', 'site:id,name']), $isNew ? 201 : 200);
    }
}
