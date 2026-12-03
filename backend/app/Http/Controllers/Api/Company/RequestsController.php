<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceCorrection;
use App\Models\LeaveRequest;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\Notifier;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Attendance corrections and leave requests (admin review). */
class RequestsController extends Controller
{
    public function corrections(Request $request)
    {
        return response()->json(
            AttendanceCorrection::with(['employee:id,name,employee_code', 'attendance'])
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->latest()->paginate($this->perPage($request))
        );
    }

    public function reviewCorrection(Request $request, AttendanceCorrection $correction)
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['approved', 'rejected'])], 'note' => ['nullable', 'string', 'max:255']]);
        if ($correction->status !== 'pending') {
            throw ValidationException::withMessages(['correction' => __('This request was already reviewed.')]);
        }
        $company = $this->company($request);

        DB::transaction(function () use ($correction, $data, $request, $company) {
            if ($data['decision'] === 'approved') {
                $attendance = $correction->attendance ?? Attendance::firstOrNew(['employee_id' => $correction->employee_id, 'date' => $correction->date->format('Y-m-d')]);
                $old = $attendance->exists ? $attendance->only(['status', 'punch_in_at', 'punch_out_at']) : null;
                if (! $attendance->exists) {
                    $attendance->fill(['site_id' => $correction->employee->activeAssignment?->site_id, 'source' => 'manual']);
                }
                if ($correction->requested_punch_in_at) {
                    $attendance->punch_in_at = $correction->requested_punch_in_at;
                }
                if ($correction->requested_punch_out_at) {
                    $attendance->punch_out_at = $correction->requested_punch_out_at;
                }
                if ($correction->requested_status) {
                    $attendance->status = $correction->requested_status;
                }
                $attendance->approval_status = 'approved';
                $attendance->notes = trim(($attendance->notes ? $attendance->notes.' | ' : '').'Corrected: '.$correction->reason);
                $attendance->setRelation('employee', $correction->employee);
                AttendanceService::for($company)->evaluate($attendance);
                $attendance->save();
                $correction->attendance_id = $attendance->id;
                AuditLogger::log('attendance.corrected', $attendance, $old, $attendance->only(['status', 'punch_in_at', 'punch_out_at']));
            }
            $correction->fill(['status' => $data['decision'], 'reviewed_by' => $request->user()->id, 'reviewed_at' => now(), 'review_note' => $data['note']])->save();
        });

        if ($correction->employee->user_id) {
            Notifier::user($correction->employee->user_id, 'correction.reviewed', __('Correction request :decision', ['decision' => __($data['decision'])]), $data['note'], [], $company->id);
        }

        return response()->json($correction->fresh(['employee:id,name', 'attendance']));
    }

    public function leaves(Request $request)
    {
        return response()->json(
            LeaveRequest::with(['employee:id,name,employee_code', 'reviewer:id,name'])
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
                ->latest()->paginate($this->perPage($request))
        );
    }

    public function reviewLeave(Request $request, LeaveRequest $leave)
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['approved', 'rejected'])], 'note' => ['nullable', 'string', 'max:255']]);
        if ($leave->status !== 'pending') {
            throw ValidationException::withMessages(['leave' => __('This request was already reviewed.')]);
        }
        $leave->update(['status' => $data['decision'], 'reviewed_by' => $request->user()->id, 'reviewed_at' => now(), 'review_note' => $data['note']]);

        if ($data['decision'] === 'approved') {
            // Mark past/today absent rows inside the leave window as on_leave
            foreach (CarbonPeriod::create($leave->from_date, $leave->to_date) as $d) {
                Attendance::where('employee_id', $leave->employee_id)->whereDate('date', $d->format('Y-m-d'))
                    ->whereNull('punch_in_at')->update(['status' => 'on_leave', 'labour_cost' => 0, 'day_fraction' => 0]);
            }
        }
        AuditLogger::log('leave.'.$data['decision'], $leave);
        if ($leave->employee->user_id) {
            Notifier::user($leave->employee->user_id, 'leave.reviewed', __('Leave request :decision', ['decision' => __($data['decision'])]), $data['note'], [], $leave->company_id);
        }

        return response()->json($leave->fresh(['employee:id,name', 'reviewer:id,name']));
    }
}
