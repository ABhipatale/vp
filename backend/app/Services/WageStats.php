<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Payroll;
use Illuminate\Support\Facades\DB;

/** Day-basis wage figures: today's हजेरी and unpaid wages. */
class WageStats
{
    /** Approved earnings not yet covered by a finalized settlement + unpaid part of finalized settlements. */
    public static function unpaid(Company $company, ?int $employeeId = null): float
    {
        $unsettled = (float) Attendance::where('attendance.company_id', $company->id)
            ->when($employeeId, fn ($q) => $q->where('attendance.employee_id', $employeeId))
            ->where('attendance.approval_status', 'approved')
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))->from('payrolls')
                    ->whereColumn('payrolls.employee_id', 'attendance.employee_id')
                    ->where('payrolls.status', '!=', 'draft')
                    ->whereColumn('payrolls.period_start', '<=', 'attendance.date')
                    ->whereColumn('payrolls.period_end', '>=', 'attendance.date');
            })->sum('attendance.labour_cost');

        $settledUnpaid = (float) Payroll::where('company_id', $company->id)
            ->when($employeeId, fn ($q) => $q->where('employee_id', $employeeId))
            ->whereIn('status', ['finalized', 'partially_paid'])
            ->sum(DB::raw('net_payable - paid_amount'));

        return round($unsettled + $settledUnpaid, 2);
    }

    /** Today's wages: closed days at their recorded cost, open shifts estimated at the full-day rate. */
    public static function today(Company $company, string $date, ?int $employeeId = null): array
    {
        $svc = AttendanceService::for($company);
        $rows = Attendance::with('employee.salary')->where('company_id', $company->id)
            ->when($employeeId, fn ($q) => $q->where('employee_id', $employeeId))
            ->whereDate('date', $date)->where('approval_status', '!=', 'rejected')->whereNotNull('punch_in_at')->get();
        $amount = 0;
        $estimated = 0;
        foreach ($rows as $a) {
            if ($a->punch_out_at) {
                $amount += (float) $a->labour_cost;
            } elseif ($s = $a->employee?->salary) {
                $estimated += $svc->perDayRate($s->wage_type, (float) $s->daily_rate, (float) $s->monthly_salary);
            }
        }

        return ['amount' => round($amount + $estimated, 2), 'estimated' => round($estimated, 2), 'workers' => $rows->count()];
    }

    public static function lastSettledTo(Employee $employee): ?string
    {
        return Payroll::where('employee_id', $employee->id)->where('status', '!=', 'draft')->max('period_end');
    }
}
