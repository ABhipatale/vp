<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceLocation;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Shift;
use App\Models\Site;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * All attendance rules live here. Times are always taken from the server clock,
 * and GPS coordinates are validated server-side against the site geofence.
 */
class AttendanceService
{
    public function __construct(private readonly Company $company) {}

    public static function for(Company $company): self
    {
        return new self($company);
    }

    public function now(): CarbonInterface
    {
        return Carbon::now($this->company->timezone);
    }

    public function shiftFor(Employee $employee): object
    {
        $shift = $employee->shift ?? Shift::where('company_id', $this->company->id)->where('is_default', true)->first();

        return $shift ?? (object) [
            'id' => null, 'start_time' => '09:00:00', 'end_time' => '18:00:00', 'grace_minutes' => 15,
            'half_day_minutes' => 240, 'full_day_minutes' => 480, 'overtime_after_minutes' => 480,
        ];
    }

    public function assignedSite(Employee $employee): ?Site
    {
        return $employee->activeAssignment?->site;
    }

    /**
     * Validate coordinates against a site. Returns [distance_m, within_fence].
     */
    /** Why the last punch was sent for review: null | 'outside' | 'accuracy' | 'outside_accuracy'. */
    public ?string $reviewReason = null;

    /**
     * Validate coordinates against a site. Returns [distance_m, within_fence, low_accuracy].
     * Weak GPS: strict mode rejects; flag mode accepts the punch but sends it for approval.
     */
    public function checkLocation(?Site $site, float $lat, float $lng, ?float $accuracy): array
    {
        $maxAccuracy = (float) $this->company->setting('max_gps_accuracy_m');
        $lowAccuracy = $accuracy !== null && $maxAccuracy > 0 && $accuracy > $maxAccuracy;
        if ($lowAccuracy && $this->company->setting('geofence_mode') === 'strict') {
            throw ValidationException::withMessages([
                'accuracy' => __('GPS accuracy is too low (±:accuracy m). Move to an open area and try again (needs ±:max m or better).', ['accuracy' => round($accuracy), 'max' => $maxAccuracy]),
            ]);
        }

        if (! $site || ! $site->hasGeofence()) {
            return [null, null, $lowAccuracy];
        }

        $distance = Geo::distance($lat, $lng, $site->latitude, $site->longitude);
        // Give the employee the benefit of their reported GPS accuracy, capped at 50 m.
        $tolerance = min((float) ($accuracy ?? 0), 50);
        $within = $distance <= ($site->geofence_radius_m + $tolerance);

        return [$distance, $within, $lowAccuracy];
    }

    /** Direct punching (default) or admin approval for outside-site / weak-GPS punches. */
    public function requiresApproval(): bool
    {
        return (bool) $this->company->setting('punch_requires_approval');
    }

    private function reviewReasonFor(?bool $within, bool $lowAccuracy): ?string
    {
        if (! $this->requiresApproval()) {
            return null; // punch is approved directly; distance & accuracy are still recorded
        }

        return match (true) {
            $within === false && $lowAccuracy => 'outside_accuracy',
            $within === false => 'outside',
            $lowAccuracy => 'accuracy',
            default => null,
        };
    }

    private function appendNote(?string $notes, string $add): string
    {
        return trim(($notes ? $notes.' | ' : '').$add);
    }

    public function punchIn(Employee $employee, array $data, Request $request): Attendance
    {
        if ($employee->status !== 'active') {
            throw ValidationException::withMessages(['employee' => __('Your employee profile is not active.')]);
        }

        $now = $this->now();
        $site = $this->assignedSite($employee);
        if (! $site) {
            throw ValidationException::withMessages(['site' => __('You are not assigned to any site. Contact your administrator.')]);
        }

        [$distance, $within, $lowAccuracy] = $this->checkLocation($site, $data['latitude'], $data['longitude'], $data['accuracy'] ?? null);
        $this->reviewReason = $this->reviewReasonFor($within, $lowAccuracy);

        if ($within === false && $this->company->setting('geofence_mode') === 'strict') {
            throw ValidationException::withMessages([
                'location' => __('You are :distance m away from :site. Punch in is allowed within :radius m.', ['distance' => $distance, 'site' => $site->name, 'radius' => $site->geofence_radius_m]),
            ]);
        }

        $shift = $this->shiftFor($employee);

        return DB::transaction(function () use ($employee, $now, $site, $data, $distance, $within, $lowAccuracy, $shift, $request) {
            // Lock to prevent duplicate punch-ins from double taps / concurrent requests.
            $existing = Attendance::where('employee_id', $employee->id)
                ->whereDate('date', $now->toDateString())->lockForUpdate()->first();

            if ($existing && $existing->punch_in_at) {
                throw ValidationException::withMessages(['attendance' => __('You have already punched in today.')]);
            }
            if ($existing && in_array($existing->status, ['on_leave', 'holiday'])) {
                throw ValidationException::withMessages(['attendance' => __('Today is marked as :status.', ['status' => __($existing->status)])]);
            }

            $shiftStart = Carbon::parse($now->toDateString().' '.$shift->start_time, $this->company->timezone);
            $lateThreshold = $shiftStart->copy()->addMinutes($shift->grace_minutes);
            $late = $now->greaterThan($lateThreshold) ? (int) $shiftStart->diffInMinutes($now) : 0;

            $attendance = $existing ?? new Attendance(['employee_id' => $employee->id, 'date' => $now->toDateString()]);
            $attendance->fill([
                'company_id' => $this->company->id,
                'site_id' => $site->id,
                'shift_id' => $shift->id,
                'punch_in_at' => $now->copy()->utc(),
                'punch_in_lat' => $data['latitude'],
                'punch_in_lng' => $data['longitude'],
                'punch_in_distance_m' => $distance,
                'punch_in_within_fence' => $within,
                'late_minutes' => $late,
                'status' => $late > 0 ? 'late' : 'present',
                'approval_status' => $this->reviewReason ? 'pending' : 'approved',
                'source' => 'app',
                'notes' => $lowAccuracy
                    ? $this->appendNote($data['notes'] ?? null, __('Low GPS accuracy (±:accuracy m)', ['accuracy' => round($data['accuracy'])]))
                    : ($data['notes'] ?? null),
            ]);
            $attendance->save();

            $this->recordLocation($attendance, 'punch_in', $data, $distance, $within, $request);
            AuditLogger::log('attendance.punch_in', $attendance, null, [
                'site_id' => $site->id, 'distance_m' => $distance, 'within_fence' => $within,
            ]);

            if ($within === false && $this->requiresApproval()) {
                Notifier::companyAdmins($this->company->id, 'attendance.outside_geofence',
                    __(':name punched in outside the geofence', ['name' => $employee->name]),
                    __(':distance m from :site. Review required.', ['distance' => $distance, 'site' => $site->name]), ['attendance_id' => $attendance->id]);
            } elseif ($lowAccuracy && $this->requiresApproval()) {
                Notifier::companyAdmins($this->company->id, 'attendance.low_accuracy',
                    __(':name punched in with weak GPS', ['name' => $employee->name]),
                    __('GPS accuracy ±:accuracy m at :site. Review required.', ['accuracy' => round($data['accuracy']), 'site' => $site->name]), ['attendance_id' => $attendance->id]);
            }

            return $attendance;
        });
    }

    public function punchOut(Employee $employee, array $data, Request $request): Attendance
    {
        $now = $this->now();

        return DB::transaction(function () use ($employee, $now, $data, $request) {
            $attendance = Attendance::where('employee_id', $employee->id)
                ->whereNotNull('punch_in_at')->whereNull('punch_out_at')
                ->orderByDesc('date')->lockForUpdate()->first();

            if (! $attendance) {
                throw ValidationException::withMessages(['attendance' => __('No active punch-in found.')]);
            }

            [$distance, $within, $lowAccuracy] = $this->checkLocation($attendance->site, $data['latitude'], $data['longitude'], $data['accuracy'] ?? null);
            $this->reviewReason = $this->reviewReasonFor($within, $lowAccuracy);

            if ($within === false && $this->company->setting('geofence_mode') === 'strict') {
                throw ValidationException::withMessages([
                    'location' => __('You are :distance m away from :site. Punch out is allowed within :radius m.', ['distance' => $distance, 'site' => $attendance->site->name, 'radius' => $attendance->site->geofence_radius_m]),
                ]);
            }

            $attendance->fill([
                'punch_out_at' => $now->copy()->utc(),
                'punch_out_lat' => $data['latitude'],
                'punch_out_lng' => $data['longitude'],
                'punch_out_distance_m' => $distance,
                'punch_out_within_fence' => $within,
            ]);
            if ($this->reviewReason) {
                $attendance->approval_status = 'pending';
            }
            if ($lowAccuracy) {
                $attendance->notes = $this->appendNote($attendance->notes, __('Low GPS accuracy at punch-out (±:accuracy m)', ['accuracy' => round($data['accuracy'])]));
            }
            if (! empty($data['notes'])) {
                $attendance->notes = trim(($attendance->notes ? $attendance->notes.' | ' : '').$data['notes']);
            }

            $this->evaluate($attendance);
            $attendance->save();

            $this->recordLocation($attendance, 'punch_out', $data, $distance, $within, $request);
            AuditLogger::log('attendance.punch_out', $attendance, null, [
                'worked_minutes' => $attendance->worked_minutes, 'status' => $attendance->status, 'within_fence' => $within,
            ]);

            return $attendance;
        });
    }

    public function ping(Employee $employee, array $data, Request $request): ?AttendanceLocation
    {
        $attendance = Attendance::where('employee_id', $employee->id)
            ->whereNotNull('punch_in_at')->whereNull('punch_out_at')->orderByDesc('date')->first();

        if (! $attendance || ! $employee->location_consent_at) {
            return null;
        }

        $distance = null;
        $within = null;
        if ($attendance->site?->hasGeofence()) {
            $distance = Geo::distance($data['latitude'], $data['longitude'], $attendance->site->latitude, $attendance->site->longitude);
            $within = $distance <= $attendance->site->geofence_radius_m;
        }

        return $this->recordLocation($attendance, 'ping', $data, $distance, $within, $request);
    }

    private function recordLocation(Attendance $attendance, string $type, array $data, ?int $distance, ?bool $within, Request $request): AttendanceLocation
    {
        return AttendanceLocation::create([
            'company_id' => $attendance->company_id,
            'attendance_id' => $attendance->id,
            'employee_id' => $attendance->employee_id,
            'type' => $type,
            'latitude' => $data['latitude'],
            'longitude' => $data['longitude'],
            'accuracy_m' => $data['accuracy'] ?? null,
            'distance_m' => $distance,
            'within_fence' => $within,
            'recorded_at' => now(),
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 250),
        ]);
    }

    /**
     * Derive worked hours, late/early minutes, status, day fraction and the day's cost from the punch times.
     * Overtime is NOT calculated automatically: admins add it per day (overtime_minutes / overtime_amount),
     * and may override a day's wage (wage_override). Both survive re-evaluation.
     */
    public function evaluate(Attendance $attendance): Attendance
    {
        $employee = $attendance->employee;
        $shift = $attendance->shift ?? $this->shiftFor($employee);
        $tz = $this->company->timezone;

        if (in_array($attendance->status, ['on_leave', 'holiday', 'absent']) && ! $attendance->punch_in_at) {
            $attendance->fill(['worked_minutes' => 0, 'late_minutes' => 0, 'early_leave_minutes' => 0, 'day_fraction' => 0]);

            return $this->recost($attendance);
        }

        if (! $attendance->punch_in_at || ! $attendance->punch_out_at) {
            return $attendance;
        }

        $date = $attendance->date->format('Y-m-d');
        $in = $attendance->punch_in_at->copy()->setTimezone($tz);
        $out = $attendance->punch_out_at->copy()->setTimezone($tz);
        $shiftStart = Carbon::parse("$date {$shift->start_time}", $tz);
        $shiftEnd = Carbon::parse("$date {$shift->end_time}", $tz);
        if ($shiftEnd->lessThanOrEqualTo($shiftStart)) {
            $shiftEnd->addDay(); // overnight shift
        }

        $worked = max(0, (int) $in->diffInMinutes($out));
        $late = $in->greaterThan($shiftStart->copy()->addMinutes($shift->grace_minutes)) ? (int) $shiftStart->diffInMinutes($in) : 0;
        $early = $out->lessThan($shiftEnd) ? (int) $out->diffInMinutes($shiftEnd) : 0;

        if ($worked < $shift->half_day_minutes) {
            $status = 'absent';
            $fraction = 0;
        } elseif ($worked < $shift->full_day_minutes) {
            $status = 'half_day';
            $fraction = 0.5;
        } else {
            $status = $late > 0 ? 'late' : 'present';
            $fraction = 1;
        }

        $attendance->fill([
            'worked_minutes' => $worked,
            'late_minutes' => $late,
            'early_leave_minutes' => $early,
            'status' => $status,
            'day_fraction' => $fraction,
        ]);

        return $this->recost($attendance);
    }

    /** day cost = (wage override ?? daily rate × day fraction) + manual overtime. Rejected days cost nothing. */
    public function recost(Attendance $attendance): Attendance
    {
        $attendance->labour_cost = $attendance->approval_status === 'rejected'
            ? 0
            : $this->labourCost($attendance->employee, (float) $attendance->day_fraction, $attendance->wage_override, (float) $attendance->overtime_amount);

        return $attendance;
    }

    /** Cost of one attendance day. */
    public function labourCost(Employee $employee, float $fraction, ?float $override = null, float $overtimeAmount = 0): float
    {
        $salary = $employee->salary;
        $base = $override ?? ($salary ? $this->perDayRate($salary->wage_type, $salary->daily_rate, $salary->monthly_salary) * $fraction : 0);

        return round($base + $overtimeAmount, 2);
    }

    /** Suggested overtime pay for N hours (the admin can still type any amount). */
    public function overtimeForHours(Employee $employee, float $hours): float
    {
        $salary = $employee->salary;

        return $salary ? round($hours * $this->overtimeRate($salary, $this->shiftFor($employee)), 2) : 0;
    }

    /**
     * After a rate change: re-cost days from $from that are not part of a finalized settlement and have no
     * manual wage override. Returns [days_updated, amount_change]. Draft settlements are recalculated by the caller.
     */
    public function repriceUnsettled(Employee $employee, string $from): array
    {
        $employee->unsetRelation('salary');
        $employee->load('salary');
        $changed = 0;
        $delta = 0.0;
        Attendance::where('employee_id', $employee->id)->whereDate('date', '>=', $from)
            ->where('approval_status', '!=', 'rejected')->whereNull('wage_override')
            ->whereNotExists(fn ($q) => $q->select(\Illuminate\Support\Facades\DB::raw(1))->from('payrolls')
                ->whereColumn('payrolls.employee_id', 'attendance.employee_id')->where('payrolls.status', '!=', 'draft')
                ->whereColumn('payrolls.period_start', '<=', 'attendance.date')->whereColumn('payrolls.period_end', '>=', 'attendance.date'))
            ->get()->each(function (Attendance $a) use ($employee, &$changed, &$delta) {
                $a->setRelation('employee', $employee);
                $old = (float) $a->labour_cost;
                $this->recost($a);
                if (abs($a->labour_cost - $old) > 0.001) {
                    $a->save();
                    $changed++;
                    $delta += $a->labour_cost - $old;
                }
            });

        return [$changed, round($delta, 2)];
    }

    public function perDayRate(string $wageType, float $dailyRate, float $monthlySalary): float
    {
        if ($wageType === 'daily') {
            return $dailyRate;
        }
        $days = max(1, (int) $this->company->setting('working_days_per_month'));

        return round($monthlySalary / $days, 2);
    }

    public function overtimeRate($salary, object $shift): float
    {
        if ($salary->overtime_rate_per_hour > 0) {
            return (float) $salary->overtime_rate_per_hour;
        }
        $perDay = $this->perDayRate($salary->wage_type, $salary->daily_rate, $salary->monthly_salary);
        $hours = max(1, $shift->full_day_minutes / 60);

        return round($perDay / $hours * (float) $this->company->setting('overtime_multiplier'), 2);
    }

    /** Close sessions that were never punched out (forgotten punch-out). Flags them for review. */
    public function autoCloseOpenSessions(): int
    {
        $today = $this->now()->toDateString();
        $count = 0;

        Attendance::where('company_id', $this->company->id)
            ->whereNotNull('punch_in_at')->whereNull('punch_out_at')
            ->whereDate('date', '<', $today)
            ->with('employee.salary', 'shift')
            ->each(function (Attendance $a) use (&$count) {
                $shift = $a->shift ?? $this->shiftFor($a->employee);
                $end = Carbon::parse($a->date->format('Y-m-d').' '.$shift->end_time, $this->company->timezone);
                if ($end->lessThan($a->punch_in_at)) {
                    $end = $a->punch_in_at->copy()->setTimezone($this->company->timezone)->addMinutes($shift->full_day_minutes);
                }
                $a->punch_out_at = $end->utc();
                $a->auto_closed = true;
                $a->approval_status = 'pending';
                $a->notes = trim(($a->notes ? $a->notes.' | ' : '').'Auto-closed: no punch-out recorded');
                $this->evaluate($a);
                $a->save();
                AuditLogger::log('attendance.auto_closed', $a, null, ['punch_out_at' => (string) $a->punch_out_at], $a->company_id);
                $count++;
            });

        if ($count) {
            Notifier::companyAdmins($this->company->id, 'attendance.auto_closed', __(':count attendance session(s) auto-closed', ['count' => $count]), __('Employees forgot to punch out. Review pending approvals.'));
        }

        return $count;
    }

    /** Create absent / holiday / leave rows for a finished day so reports are complete. */
    public function finalizeDay(string $date): int
    {
        $day = Carbon::parse($date, $this->company->timezone);
        $isWeeklyOff = in_array($day->dayOfWeek, (array) $this->company->setting('weekly_off'));
        $holiday = \App\Models\Holiday::where('company_id', $this->company->id)->whereDate('date', $date)->first();
        $created = 0;

        Employee::where('company_id', $this->company->id)->where('status', 'active')
            ->where(fn ($q) => $q->whereNull('joining_date')->orWhereDate('joining_date', '<=', $date))
            ->whereDoesntHave('attendance', fn ($q) => $q->whereDate('date', $date))
            ->each(function (Employee $e) use ($date, $holiday, $isWeeklyOff, &$created) {
                if ($isWeeklyOff && ! $holiday) {
                    return; // weekly off: no record needed
                }
                $onLeave = \App\Models\LeaveRequest::where('employee_id', $e->id)->where('status', 'approved')
                    ->whereDate('from_date', '<=', $date)->whereDate('to_date', '>=', $date)->exists();

                Attendance::create([
                    'company_id' => $this->company->id,
                    'employee_id' => $e->id,
                    'site_id' => $e->activeAssignment?->site_id,
                    'date' => $date,
                    'status' => $holiday ? 'holiday' : ($onLeave ? 'on_leave' : 'absent'),
                    'approval_status' => 'approved',
                    'source' => 'system',
                ]);
                $created++;
            });

        return $created;
    }
}
