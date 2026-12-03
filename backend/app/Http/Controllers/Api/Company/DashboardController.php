<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceCorrection;
use App\Models\ClientPayment;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\EmployeePayment;
use App\Models\LeaveRequest;
use App\Models\Payroll;
use App\Models\Site;
use App\Models\SiteExpense;
use App\Services\AttendanceService;
use App\Services\SiteFinanceService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function __invoke(Request $request)
    {
        $company = $this->company($request);
        $now = AttendanceService::for($company)->now();
        $today = $now->toDateString();
        $monthStart = $now->copy()->startOfMonth()->toDateString();
        $month = $now->format('Y-m');

        $activeEmployees = Employee::where('status', 'active')->count();
        $todayRows = Attendance::whereDate('date', $today)->get(['status', 'punch_in_at', 'punch_out_at', 'approval_status']);
        $present = $todayRows->whereNotNull('punch_in_at')->count();
        $onLeave = $todayRows->where('status', 'on_leave')->count()
            + LeaveRequest::where('status', 'approved')->whereDate('from_date', '<=', $today)->whereDate('to_date', '>=', $today)
                ->whereNotIn('employee_id', Attendance::whereDate('date', $today)->pluck('employee_id'))->count();
        $late = $todayRows->where('status', 'late')->count();

        $revenue = (float) ClientPayment::whereDate('received_on', '>=', $monthStart)->sum('amount');
        $labour = (float) Attendance::whereDate('date', '>=', $monthStart)->where('approval_status', '!=', 'rejected')->sum('labour_cost');
        $expenses = (float) SiteExpense::whereDate('expense_date', '>=', $monthStart)->sum('amount');
        $payrollTotal = (float) Payroll::where('month', $month)->sum('gross_earnings');

        // 14-day attendance trend
        $trendRows = Attendance::whereDate('date', '>=', $now->copy()->subDays(13)->toDateString())
            ->selectRaw("date,
                SUM(CASE WHEN status IN ('present','overtime') THEN 1 ELSE 0 END) as present,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late,
                SUM(CASE WHEN status = 'half_day' THEN 1 ELSE 0 END) as half_day,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
                SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END) as on_leave")
            ->groupBy('date')->get()->keyBy(fn ($r) => $r->date->format('Y-m-d'));
        $trend = collect(range(13, 0))->map(function ($i) use ($now, $trendRows) {
            $d = $now->copy()->subDays($i)->toDateString();
            $r = $trendRows[$d] ?? null;

            return [
                'date' => $d,
                'present' => (int) ($r->present ?? 0) + (int) ($r->late ?? 0),
                'late' => (int) ($r->late ?? 0),
                'half_day' => (int) ($r->half_day ?? 0),
                'absent' => (int) ($r->absent ?? 0),
                'on_leave' => (int) ($r->on_leave ?? 0),
            ];
        });

        // Site profitability (month to date)
        $sites = Site::whereIn('status', ['active', 'on_hold'])->get();
        $siteProfit = $sites->map(function ($s) use ($monthStart, $today) {
            $f = SiteFinanceService::summary($s, $monthStart, $today);

            return ['id' => $s->id, 'name' => $s->name, 'revenue' => $f['revenue'], 'cost' => $f['total_cost'], 'profit' => $f['net_profit']];
        })->sortByDesc('revenue')->take(8)->values();

        $finance = SiteFinanceService::timeseries(null, $now->copy()->subMonthsNoOverflow(5)->startOfMonth()->toDateString(), $today, 'month', $company->id);

        $recentTx = collect()
            ->merge(ClientPayment::with('site:id,name')->latest('received_on')->latest()->limit(6)->get()->map(fn ($p) => [
                'id' => 'cp'.$p->id, 'type' => 'client_payment', 'site' => $p->site?->name, 'label' => 'Payment from '.($p->site?->name ?? 'client'), 'amount' => $p->amount, 'date' => $p->received_on->format('Y-m-d'), 'direction' => 'in',
            ]))
            ->merge(SiteExpense::with('site:id,name')->latest('expense_date')->latest()->limit(6)->get()->map(fn ($e) => [
                'id' => 'ex'.$e->id, 'type' => 'expense', 'category' => $e->category, 'site' => $e->site?->name, 'label' => ucfirst($e->category).' · '.($e->site?->name ?? ''), 'amount' => $e->amount, 'date' => $e->expense_date->format('Y-m-d'), 'direction' => 'out',
            ]))
            ->merge(EmployeeAdvance::with('employee:id,name')->latest('given_on')->latest()->limit(6)->get()->map(fn ($a) => [
                'id' => 'ad'.$a->id, 'type' => 'advance', 'name' => $a->employee?->name, 'label' => 'Advance · '.($a->employee?->name ?? ''), 'amount' => $a->amount, 'date' => $a->given_on->format('Y-m-d'), 'direction' => 'out',
            ]))
            ->merge(EmployeePayment::with('employee:id,name')->latest('paid_on')->latest()->limit(6)->get()->map(fn ($p) => [
                'id' => 'sp'.$p->id, 'type' => 'salary', 'name' => $p->employee?->name, 'label' => 'Salary · '.($p->employee?->name ?? ''), 'amount' => $p->amount, 'date' => $p->paid_on->format('Y-m-d'), 'direction' => 'out',
            ]))
            ->sortByDesc('date')->take(8)->values();

        $live = Attendance::with(['employee:id,name,employee_code,designation', 'site:id,name'])
            ->whereDate('date', $today)->whereNotNull('punch_in_at')->latest('punch_in_at')->limit(50)->get()
            ->map(fn ($a) => [
                'id' => $a->id, 'employee' => $a->employee, 'site' => $a->site, 'status' => $a->status,
                'punch_in_at' => $a->punch_in_at, 'punch_out_at' => $a->punch_out_at,
                'lat' => $a->punch_out_lat ?? $a->punch_in_lat, 'lng' => $a->punch_out_lng ?? $a->punch_in_lng,
                'within_fence' => $a->punch_out_at ? $a->punch_out_within_fence : $a->punch_in_within_fence,
                'distance_m' => $a->punch_out_at ? $a->punch_out_distance_m : $a->punch_in_distance_m,
                'approval_status' => $a->approval_status,
            ]);

        return response()->json([
            'stats' => [
                'total_employees' => Employee::count(),
                'active_employees' => $activeEmployees,
                'present_today' => $present,
                'absent_today' => max(0, $activeEmployees - $present - $onLeave),
                'on_leave_today' => $onLeave,
                'late_today' => $late,
                'currently_working' => $todayRows->whereNotNull('punch_in_at')->whereNull('punch_out_at')->count(),
                'total_sites' => Site::count(),
                'active_sites' => Site::where('status', 'active')->count(),
                'monthly_payroll' => $payrollTotal,
                'wages_today' => \App\Services\WageStats::today($company, $today),
                'unpaid_wages' => \App\Services\WageStats::unpaid($company),
                'labour_cost_mtd' => round($labour, 2),
                'total_advances_outstanding' => round((float) EmployeeAdvance::where('status', '!=', 'recovered')->sum(DB::raw('amount - recovered_amount')), 2),
                'total_expenses_mtd' => round($labour + $expenses, 2),
                'site_expenses_mtd' => round($expenses, 2),
                'total_revenue_mtd' => round($revenue, 2),
                'net_profit_mtd' => round($revenue - $labour - $expenses, 2),
            ],
            'pending' => [
                'attendance' => Attendance::where('approval_status', 'pending')->count(),
                'corrections' => AttendanceCorrection::where('status', 'pending')->count(),
                'leaves' => LeaveRequest::where('status', 'pending')->count(),
            ],
            'attendance_trend' => $trend,
            'site_profitability' => $siteProfit,
            'finance_trend' => $finance,
            'recent_transactions' => $recentTx,
            'live_attendance' => $live,
            'sites_map' => $sites->filter->hasGeofence()->map->only(['id', 'name', 'latitude', 'longitude', 'geofence_radius_m'])->values(),
        ]);
    }
}
