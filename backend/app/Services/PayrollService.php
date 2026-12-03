<?php

namespace App\Services;

use App\Models\AdvanceRecovery;
use App\Models\Attendance;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\EmployeePayment;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\Payroll;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Salary engine.
 *
 * Earnings come from approved attendance (wage × day fraction + overtime), paid leave and paid holidays.
 * Advances are a pre-payment of salary: they are deducted from net payable and NEVER treated as an expense,
 * so labour cost is counted exactly once (from attendance), avoiding double counting.
 */
class PayrollService
{
    private AttendanceService $attendance;

    public function __construct(private readonly Company $company)
    {
        $this->attendance = AttendanceService::for($company);
    }

    public static function for(Company $company): self
    {
        return new self($company);
    }

    /** Calendar-month helper (kept for monthly use / seeders): settles the month up to today. */
    public function calculate(Employee $employee, string $month, float $otherDeductions = 0): Payroll
    {
        $start = Carbon::createFromFormat('Y-m-d', "$month-01", $this->company->timezone)->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $today = $this->attendance->now()->startOfDay();

        return $this->calculateRange($employee, $start->toDateString(), ($end->lessThan($today) ? $end : $today)->toDateString(), $otherDeductions);
    }

    /** Find a settlement that overlaps [from, to] for this employee (excluding $ignoreId). */
    public function overlapping(Employee $employee, string $from, string $to, ?int $ignoreId = null): ?Payroll
    {
        return Payroll::where('employee_id', $employee->id)
            ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
            ->whereDate('period_start', '<=', $to)->whereDate('period_end', '>=', $from)
            ->orderBy('period_start')->first();
    }

    /**
     * Calculate (or recalculate) a draft wage settlement for ANY date range.
     * Earnings = Σ each approved day's हजेरी cost (that employee's own daily rate × day fraction + overtime),
     * plus paid holidays / paid leave in the range; minus advance recovery and other deductions.
     */
    public function calculateRange(Employee $employee, string $from, string $to, float $otherDeductions = 0, bool $persist = true): Payroll
    {
        $salary = $employee->salary;
        if (! $salary) {
            throw ValidationException::withMessages(['salary' => __(':name has no salary structure.', ['name' => $employee->name])]);
        }
        $tz = $this->company->timezone;
        $start = Carbon::parse($from, $tz)->startOfDay();
        $end = Carbon::parse($to, $tz)->startOfDay();
        $today = $this->attendance->now()->startOfDay();
        if ($end->lessThan($start)) {
            throw ValidationException::withMessages(['to' => __('The end date must be on or after the start date.')]);
        }
        if ($end->greaterThan($today)) {
            throw ValidationException::withMessages(['to' => __('Wages can only be settled up to today.')]);
        }

        // Same exact period → recalculate that draft; anything else overlapping is blocked (no double payment)
        $existing = Payroll::where('employee_id', $employee->id)->whereDate('period_start', $start)->whereDate('period_end', $end)->first();
        if ($existing && $existing->status !== 'draft') {
            return $existing; // finalized settlements are locked
        }
        if ($clash = $this->overlapping($employee, $start->toDateString(), $end->toDateString(), $existing?->id)) {
            throw ValidationException::withMessages(['period' => __(':name is already settled for :from – :to. Choose dates after that.', [
                'name' => $employee->name, 'from' => $clash->period_start->format('d M Y'), 'to' => $clash->period_end->format('d M Y'),
            ])]);
        }

        $records = Attendance::where('employee_id', $employee->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->where('approval_status', 'approved')->get();

        $full = $records->whereIn('status', ['present', 'late', 'overtime'])->count();
        $half = $records->where('status', 'half_day')->count();
        $workedMinutes = (int) $records->sum('worked_minutes');
        $otMinutes = (int) $records->sum('overtime_minutes');

        $perDay = $this->attendance->perDayRate($salary->wage_type, $salary->daily_rate, $salary->monthly_salary);

        // Each day's cost = (day wage or the admin's override) + overtime the admin entered for that day.
        // Overtime is never derived from punch times.
        $earnedAttendance = (float) $records->sum('labour_cost');
        $otAmount = round((float) $records->sum('overtime_amount'), 2);
        $dayWages = round($earnedAttendance - $otAmount, 2);
        $otRate = $otMinutes > 0 ? round($otAmount / ($otMinutes / 60), 2) : 0.0;

        // Working days, paid holidays
        $weeklyOff = (array) $this->company->setting('weekly_off');
        $holidays = Holiday::where('company_id', $this->company->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])->get()
            ->keyBy(fn ($h) => $h->date->format('Y-m-d'));
        $joined = $employee->joining_date ? Carbon::parse($employee->joining_date, $tz) : null;

        $workingDays = 0;
        $paidHolidays = 0;
        foreach (CarbonPeriod::create($start, $end) as $day) {
            if ($joined && $day->lessThan($joined)) {
                continue;
            }
            $key = $day->format('Y-m-d');
            if ($holidays->has($key)) {
                if ($holidays[$key]->is_paid && $this->company->setting('pay_holidays') && ! in_array($day->dayOfWeek, $weeklyOff)) {
                    $paidHolidays++;
                }
                continue;
            }
            if (! in_array($day->dayOfWeek, $weeklyOff)) {
                $workingDays++;
            }
        }

        // Approved leave: the first N leave days of each calendar month are paid (N = paid_leaves_per_month)
        $leaveDays = ['paid' => 0, 'unpaid' => 0];
        $monthsFrom = $start->copy()->startOfMonth();
        $monthsTo = $end->copy()->endOfMonth();
        $paidUsed = [];
        LeaveRequest::where('employee_id', $employee->id)->where('status', 'approved')
            ->whereDate('from_date', '<=', $monthsTo)->whereDate('to_date', '>=', $monthsFrom)->orderBy('from_date')->get()
            ->each(function ($leave) use ($start, $end, $monthsFrom, $monthsTo, $weeklyOff, $salary, &$leaveDays, &$paidUsed) {
                $lf = $leave->from_date->greaterThan($monthsFrom) ? $leave->from_date : $monthsFrom;
                $lt = $leave->to_date->lessThan($monthsTo) ? $leave->to_date : $monthsTo;
                foreach (CarbonPeriod::create($lf, $lt) as $d) {
                    if (in_array($d->dayOfWeek, $weeklyOff) || Holiday::where('company_id', $this->company->id)->whereDate('date', $d)->exists()) {
                        continue;
                    }
                    $m = $d->format('Y-m');
                    $isPaid = $leave->leave_type !== 'unpaid' && ($paidUsed[$m] ?? 0) < $salary->paid_leaves_per_month;
                    if ($isPaid) {
                        $paidUsed[$m] = ($paidUsed[$m] ?? 0) + 1;
                    }
                    if ($d->betweenIncluded($start, $end)) {
                        $leaveDays[$isPaid ? 'paid' : 'unpaid']++;
                    }
                }
            });
        $paidLeave = $leaveDays['paid'];

        $payableDays = $full + 0.5 * $half + $paidLeave + $paidHolidays;
        $basic = round($dayWages + ($paidLeave + $paidHolidays) * $perDay, 2);

        // Admin adjustments kept on the settlement: + bonus / − deduction lines (survive recalculation)
        $adjustments = collect($existing?->adjustments ?? [])->filter(fn ($a) => abs((float) ($a['amount'] ?? 0)) > 0)->values()->all();
        $bonus = round(collect($adjustments)->where('amount', '>', 0)->sum('amount'), 2);
        $penalty = round(abs(collect($adjustments)->where('amount', '<', 0)->sum('amount')), 2);
        $otherDeductions += $penalty;
        $gross = round($basic + $otAmount + $bonus, 2);

        // Advance (उचल) recovery: only advances given on/before the period end, capped by policy and earnings
        $outstanding = (float) EmployeeAdvance::where('employee_id', $employee->id)->where('status', '!=', 'recovered')
            ->whereDate('given_on', '<=', $end->toDateString())
            ->selectRaw('COALESCE(SUM(amount - recovered_amount),0) as bal')->value('bal');
        $maxPct = (float) $this->company->setting('max_advance_deduction_percent');
        $available = max(0, $gross - $otherDeductions);
        $advanceDeduction = round(min($outstanding, $available * $maxPct / 100), 2);
        $net = round(max(0, $gross - $otherDeductions - $advanceDeduction), 2);

        $absent = max(0, $workingDays - $full - $half * 0.5 - $leaveDays['paid'] - $leaveDays['unpaid']);
        $month = $start->format('Y-m');

        return DB::transaction(function () use ($persist, $adjustments, $existing, $employee, $month, $start, $end, $salary, $perDay, $full, $half, $paidLeave, $paidHolidays, $absent, $payableDays, $workedMinutes, $otMinutes, $basic, $otAmount, $gross, $advanceDeduction, $otherDeductions, $net, $otRate) {
            $payroll = $existing ?? new Payroll(['employee_id' => $employee->id, 'month' => $month]);
            $payroll->fill([
                'company_id' => $this->company->id,
                'period_start' => $start->toDateString(),
                'period_end' => $end->toDateString(),
                'wage_type' => $salary->wage_type,
                'rate' => $salary->wage_type === 'daily' ? $salary->daily_rate : $salary->monthly_salary,
                'present_days' => $full,
                'half_days' => $half,
                'paid_leave_days' => $paidLeave,
                'holiday_days' => $paidHolidays,
                'absent_days' => $absent,
                'payable_days' => $payableDays,
                'worked_minutes' => $workedMinutes,
                'overtime_minutes' => $otMinutes,
                'basic_earnings' => round($basic, 2),
                'overtime_amount' => $otAmount,
                'gross_earnings' => $gross,
                'advance_deduction' => $advanceDeduction,
                'other_deductions' => $otherDeductions,
                'adjustments' => $adjustments ?: null,
                'net_payable' => $net,
                'status' => 'draft',
            ]);
            if (! $persist) {
                return $payroll; // preview only (e.g. WhatsApp draft): nothing is saved
            }
            $payroll->save();

            $payroll->items()->delete();
            $items = [
                ['earning', 'BASIC', sprintf('Wages: %.1f payable days × %s', $payableDays, number_format($perDay, 2)), round($basic, 2), ['days' => round($payableDays, 2), 'rate' => round($perDay, 2)]],
                ['earning', 'OT', sprintf('Overtime: %.1f h', $otMinutes / 60), $otAmount, ['hours' => round($otMinutes / 60, 2), 'rate' => $otRate]],
                ['deduction', 'ADVANCE', 'Advance recovery', $advanceDeduction, null],
            ];
            foreach ($adjustments as $adj) {
                $amt = (float) $adj['amount'];
                $items[] = [$amt > 0 ? 'earning' : 'deduction', $amt > 0 ? 'BONUS' : 'DEDUCT', (string) $adj['label'], abs($amt), null];
            }
            foreach ($items as [$type, $code, $label, $amount, $meta]) {
                if ($amount > 0 || $code === 'BASIC') {
                    $payroll->items()->create(compact('type', 'code', 'label', 'amount', 'meta'));
                }
            }

            return $payroll->fresh(['items', 'employee']);
        });
    }

    /** Lock a payroll and apply advance recoveries FIFO. */
    public function finalize(Payroll $payroll, int $userId): Payroll
    {
        if ($payroll->status !== 'draft') {
            throw ValidationException::withMessages(['payroll' => __('Payroll is already finalized.')]);
        }

        return DB::transaction(function () use ($payroll, $userId) {
            $remaining = $payroll->advance_deduction;
            $advances = EmployeeAdvance::where('employee_id', $payroll->employee_id)
                ->where('status', '!=', 'recovered')->whereDate('given_on', '<=', $payroll->period_end)
                ->orderBy('given_on')->lockForUpdate()->get();

            foreach ($advances as $advance) {
                if ($remaining <= 0) {
                    break;
                }
                $take = round(min($advance->balance, $remaining), 2);
                if ($take <= 0) {
                    continue;
                }
                AdvanceRecovery::create(['employee_advance_id' => $advance->id, 'payroll_id' => $payroll->id, 'amount' => $take]);
                $advance->recovered_amount = round($advance->recovered_amount + $take, 2);
                $advance->refreshStatus();
                $advance->save();
                $remaining = round($remaining - $take, 2);
            }

            $payroll->update(['status' => 'finalized', 'finalized_at' => now(), 'finalized_by' => $userId]);
            AuditLogger::log('payroll.finalized', $payroll, null, ['net_payable' => $payroll->net_payable]);

            if ($payroll->employee->user_id) {
                Notifier::user($payroll->employee->user_id, 'payroll.finalized', __('Salary for :month is ready', ['month' => $payroll->month]),
                    __('Net payable: :amount', ['amount' => number_format($payroll->net_payable, 2)]), ['payroll_id' => $payroll->id], $payroll->company_id);
            }

            return $payroll->fresh(['items', 'employee']);
        });
    }

    /** Reopen a finalized (unpaid) payroll: reverses advance recoveries. */
    public function reopen(Payroll $payroll): Payroll
    {
        if ($payroll->paid_amount > 0) {
            throw ValidationException::withMessages(['payroll' => __('Payroll with payments cannot be reopened.')]);
        }

        return DB::transaction(function () use ($payroll) {
            foreach ($payroll->recoveries()->with('advance')->get() as $recovery) {
                $advance = $recovery->advance;
                $advance->recovered_amount = round(max(0, $advance->recovered_amount - $recovery->amount), 2);
                $advance->refreshStatus();
                $advance->save();
                $recovery->delete();
            }
            $payroll->update(['status' => 'draft', 'finalized_at' => null, 'finalized_by' => null]);
            AuditLogger::log('payroll.reopened', $payroll);

            return $payroll->fresh(['items', 'employee']);
        });
    }

    public function recordPayment(Payroll $payroll, array $data, int $userId): EmployeePayment
    {
        if ($payroll->status === 'draft') {
            throw ValidationException::withMessages(['payroll' => __('Finalize the payroll before recording payments.')]);
        }
        if ($data['amount'] > $payroll->outstanding + 0.001) {
            throw ValidationException::withMessages(['amount' => __('Amount exceeds the outstanding balance of :amount', ['amount' => number_format($payroll->outstanding, 2)])]);
        }

        return DB::transaction(function () use ($payroll, $data, $userId) {
            $payment = EmployeePayment::create($data + [
                'company_id' => $payroll->company_id,
                'employee_id' => $payroll->employee_id,
                'payroll_id' => $payroll->id,
                'created_by' => $userId,
            ]);
            $payroll->paid_amount = round($payroll->paid_amount + $data['amount'], 2);
            $payroll->status = $payroll->paid_amount + 0.001 >= $payroll->net_payable ? 'paid' : 'partially_paid';
            $payroll->save();
            AuditLogger::log('payroll.payment', $payroll, null, ['amount' => $data['amount'], 'reference' => $data['reference'] ?? null]);

            return $payment;
        });
    }
}
