<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\ClientPayment;
use App\Models\EmployeeAdvance;
use App\Models\EmployeePayment;
use App\Models\Site;
use App\Models\SiteExpense;
use Illuminate\Support\Facades\DB;

/**
 * Site-wise profit & loss.
 *   Revenue  = client payments received
 *   Expenses = labour cost (from approved attendance) + material + transport + other site expenses
 *   Net      = Revenue − Expenses
 * Employee advances are salary pre-payments and are intentionally excluded (no double counting).
 */
class SiteFinanceService
{
    public static function summary(Site $site, ?string $from = null, ?string $to = null): array
    {
        $range = fn ($q, $col) => $q->when($from, fn ($q) => $q->whereDate($col, '>=', $from))
            ->when($to, fn ($q) => $q->whereDate($col, '<=', $to));

        $revenue = (float) $range(ClientPayment::where('site_id', $site->id), 'received_on')->sum('amount');
        $advanceReceived = (float) $range(ClientPayment::where('site_id', $site->id)->where('payment_type', 'advance'), 'received_on')->sum('amount');

        $labour = (float) $range(Attendance::where('site_id', $site->id)->where('approval_status', '!=', 'rejected'), 'date')->sum('labour_cost');

        $byCategory = $range(SiteExpense::where('site_id', $site->id), 'expense_date')
            ->select('category', DB::raw('SUM(amount) as total'))->groupBy('category')->pluck('total', 'category')
            ->map(fn ($v) => (float) $v)->all();
        $otherExpenses = array_sum($byCategory);

        $totalCost = $labour + $otherExpenses;
        $net = $revenue - $totalCost;
        $totalReceivedAllTime = (float) ClientPayment::where('site_id', $site->id)->sum('amount');

        return [
            'revenue' => round($revenue, 2),
            'advance_received' => round($advanceReceived, 2),
            'labour_cost' => round($labour, 2),
            'expenses_by_category' => array_merge(
                ['material' => 0, 'transportation' => 0, 'equipment' => 0, 'subcontractor' => 0, 'other' => 0],
                $byCategory
            ),
            'other_expenses' => round($otherExpenses, 2),
            'total_cost' => round($totalCost, 2),
            'net_profit' => round($net, 2),
            'profit_margin' => $revenue > 0 ? round($net / $revenue * 100, 2) : null,
            'contract_value' => (float) $site->contract_value,
            'budget' => (float) $site->budget,
            'budget_used_percent' => $site->budget > 0 ? round($totalCost / $site->budget * 100, 2) : null,
            'outstanding_receivable' => round(max(0, $site->contract_value - $totalReceivedAllTime), 2),
        ];
    }

    public static function employeeLabour(Site $site, ?string $from = null, ?string $to = null): array
    {
        return Attendance::where('site_id', $site->id)->where('approval_status', '!=', 'rejected')
            ->when($from, fn ($q) => $q->whereDate('date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('date', '<=', $to))
            ->select('employee_id',
                DB::raw('SUM(day_fraction) as days'),
                DB::raw('SUM(worked_minutes) as worked_minutes'),
                DB::raw('SUM(overtime_minutes) as overtime_minutes'),
                DB::raw('SUM(labour_cost) as labour_cost'))
            ->groupBy('employee_id')->with('employee:id,name,employee_code,designation')
            ->orderByDesc('labour_cost')->get()
            ->map(fn ($r) => [
                'employee_id' => $r->employee_id,
                'name' => $r->employee?->name,
                'employee_code' => $r->employee?->employee_code,
                'designation' => $r->employee?->designation,
                'days' => (float) $r->days,
                'hours' => round($r->worked_minutes / 60, 1),
                'overtime_hours' => round($r->overtime_minutes / 60, 1),
                'labour_cost' => round((float) $r->labour_cost, 2),
            ])->all();
    }

    /** Revenue vs cost time series grouped by day|week|month. */
    public static function timeseries(Site|int|null $site, string $from, string $to, string $group = 'day', ?int $companyId = null): array
    {
        $fmt = match ($group) {
            'month' => '%Y-%m',
            'week' => '%x-W%v',
            default => '%Y-%m-%d',
        };
        $siteId = $site instanceof Site ? $site->id : $site;

        $q = fn ($model, $dateCol, $sumCol, $extra = null) => $model::query()
            ->when($siteId, fn ($q) => $q->where('site_id', $siteId))
            ->when($companyId, fn ($q) => $q->where('company_id', $companyId))
            ->whereDate($dateCol, '>=', $from)->whereDate($dateCol, '<=', $to)
            ->when($extra, $extra)
            ->selectRaw("DATE_FORMAT($dateCol, '$fmt') as period, SUM($sumCol) as total")
            ->groupBy('period')->pluck('total', 'period');

        $revenue = $q(ClientPayment::class, 'received_on', 'amount');
        $labour = $q(Attendance::class, 'date', 'labour_cost', fn ($q) => $q->where('approval_status', '!=', 'rejected'));
        $expenses = $q(SiteExpense::class, 'expense_date', 'amount');

        $periods = collect($revenue->keys())->merge($labour->keys())->merge($expenses->keys())->unique()->sort()->values();

        return $periods->map(fn ($p) => [
            'period' => $p,
            'revenue' => round((float) ($revenue[$p] ?? 0), 2),
            'labour' => round((float) ($labour[$p] ?? 0), 2),
            'expenses' => round((float) ($expenses[$p] ?? 0), 2),
            'profit' => round((float) ($revenue[$p] ?? 0) - (float) ($labour[$p] ?? 0) - (float) ($expenses[$p] ?? 0), 2),
        ])->all();
    }

    /**
     * Cash view per site for a date range:
     *   client received − wages paid − advances (उचल) given − site expenses = net cash balance (निव्वळ शिल्लक).
     * Wage payments are made per worker, so each payment is split across sites in proportion to the
     * approved हजेरी cost the worker earned at each site during that settlement period.
     * Also returns wages earned at the site in the range and how much of it is still unpaid.
     */
    public static function cashflow(int $companyId, ?string $from, ?string $to, ?int $siteId = null): array
    {
        $inRange = fn ($q, $col) => $q->when($from, fn ($q) => $q->whereDate($col, '>=', $from))->when($to, fn ($q) => $q->whereDate($col, '<=', $to));

        $sites = Site::where('company_id', $companyId)->when($siteId, fn ($q) => $q->whereKey($siteId))->orderBy('name')
            ->get(['id', 'name', 'client_name', 'status', 'contract_value']);
        $blank = fn () => ['received' => 0.0, 'wages_paid' => 0.0, 'advances' => 0.0, 'expenses' => 0.0, 'wages_earned' => 0.0, 'workers' => []];
        $acc = $sites->mapWithKeys(fn ($s) => [$s->id => $blank()])->all();
        $unassigned = $blank();
        $add = function (?int $sid, string $key, float $amt, ?int $employeeId = null) use (&$acc, &$unassigned) {
            if ($sid !== null && isset($acc[$sid])) {
                $acc[$sid][$key] += $amt;
                if ($employeeId) {
                    $acc[$sid]['workers'][$employeeId] = true;
                }
            } elseif ($sid === null) {
                $unassigned[$key] += $amt;
            }
        };

        // Client payments
        $inRange(ClientPayment::where('company_id', $companyId), 'received_on')
            ->select('site_id', DB::raw('SUM(amount) as total'))->groupBy('site_id')->get()
            ->each(fn ($r) => $add($r->site_id, 'received', (float) $r->total));

        // Site expenses
        $inRange(SiteExpense::where('company_id', $companyId), 'expense_date')
            ->select('site_id', DB::raw('SUM(amount) as total'))->groupBy('site_id')->get()
            ->each(fn ($r) => $add($r->site_id, 'expenses', (float) $r->total));

        // Wages earned at each site (approved हजेरी)
        $inRange(Attendance::where('company_id', $companyId)->where('approval_status', 'approved'), 'date')
            ->select('site_id', DB::raw('SUM(labour_cost) as total'))->groupBy('site_id')->get()
            ->each(fn ($r) => $add($r->site_id, 'wages_earned', (float) $r->total));

        // Advances: by the site they were given for, else the worker's current site
        $inRange(EmployeeAdvance::with('employee.activeAssignment')->where('company_id', $companyId), 'given_on')->get()
            ->each(fn ($a) => $add($a->site_id ?? $a->employee?->activeAssignment?->site_id, 'advances', (float) $a->amount, $a->employee_id));

        // Wage payments split by site share of the settlement period
        $shareCache = [];
        $inRange(EmployeePayment::with(['payroll:id,period_start,period_end', 'employee.activeAssignment'])->where('company_id', $companyId), 'paid_on')->get()
            ->each(function ($p) use (&$shareCache, $add) {
                $shares = [];
                if ($p->payroll) {
                    $key = $p->payroll_id;
                    $shares = $shareCache[$key] ??= Attendance::where('employee_id', $p->employee_id)->where('approval_status', 'approved')
                        ->whereBetween('date', [$p->payroll->period_start->toDateString(), $p->payroll->period_end->toDateString()])
                        ->select('site_id', DB::raw('SUM(labour_cost) as total'))->groupBy('site_id')->pluck('total', 'site_id')->all();
                }
                $total = array_sum($shares);
                if ($total <= 0) {
                    $add($p->employee?->activeAssignment?->site_id, 'wages_paid', (float) $p->amount, $p->employee_id);

                    return;
                }
                foreach ($shares as $sid => $amt) {
                    $add($sid === '' ? null : (int) $sid, 'wages_paid', (float) $p->amount * $amt / $total, $p->employee_id);
                }
            });

        $rows = $sites->map(function ($s) use ($acc) {
            $a = $acc[$s->id];
            $spent = $a['wages_paid'] + $a['advances'] + $a['expenses'];

            return [
                'site' => $s->only(['id', 'name', 'client_name', 'status']),
                'received' => round($a['received'], 2),
                'wages_paid' => round($a['wages_paid'], 2),
                'advances' => round($a['advances'], 2),
                'expenses' => round($a['expenses'], 2),
                'total_spent' => round($spent, 2),
                'net_balance' => round($a['received'] - $spent, 2),
                'wages_earned' => round($a['wages_earned'], 2),
                // what the site's workers earned but have not received in cash yet (advances count as paid)
                'wages_unpaid' => round(max(0, $a['wages_earned'] - $a['wages_paid'] - $a['advances']), 2),
                'workers_paid' => count($a['workers']),
            ];
        })->values();

        $sum = fn ($k) => round($rows->sum($k), 2);

        return [
            'from' => $from, 'to' => $to,
            'rows' => $rows,
            'totals' => [
                'received' => $sum('received'), 'wages_paid' => $sum('wages_paid'), 'advances' => $sum('advances'),
                'expenses' => $sum('expenses'), 'total_spent' => $sum('total_spent'), 'net_balance' => $sum('net_balance'),
                'wages_earned' => $sum('wages_earned'), 'wages_unpaid' => $sum('wages_unpaid'),
            ],
            'unassigned' => array_map(fn ($v) => is_array($v) ? count($v) : round($v, 2), $unassigned),
        ];
    }
}
