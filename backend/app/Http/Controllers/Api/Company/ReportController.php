<?php

namespace App\Http\Controllers\Api\Company;

use App\Exports\TableExport;
use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\ClientPayment;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\EmployeePayment;
use App\Models\Payroll;
use App\Models\Site;
use App\Models\SiteExpense;
use App\Services\SiteFinanceService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;

class ReportController extends Controller
{
    public function show(Request $request, string $type)
    {
        abort_unless(in_array($type, ['attendance', 'payroll', 'sites', 'performance', 'financial', 'advances', 'site-cash']), 404);

        $filters = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'month' => ['nullable', 'date_format:Y-m'],
            'site_id' => ['nullable', 'integer'],
            'employee_id' => ['nullable', 'integer'],
            'group' => ['nullable', Rule::in(['day', 'week', 'month'])],
            'export' => ['nullable', Rule::in(['xlsx', 'pdf'])],
        ]);
        $tz = $this->company($request)->timezone;
        $filters['from'] ??= now($tz)->startOfMonth()->toDateString();
        $filters['to'] ??= now($tz)->toDateString();
        $filters['month'] ??= now($tz)->format('Y-m');

        $report = $this->{Str::camel($type)}($filters);

        if ($export = $filters['export'] ?? null) {
            return $this->export($request, $report, $export);
        }

        return response()->json($report);
    }

    private function attendance(array $f): array
    {
        $rows = Attendance::query()
            ->whereBetween('date', [$f['from'], $f['to']])
            ->when($f['site_id'] ?? null, fn ($q, $s) => $q->where('site_id', $s))
            ->when($f['employee_id'] ?? null, fn ($q, $e) => $q->where('employee_id', $e))
            ->select('employee_id',
                DB::raw("SUM(status IN ('present','overtime')) as present"),
                DB::raw("SUM(status = 'late') as late"),
                DB::raw("SUM(status = 'half_day') as half_day"),
                DB::raw("SUM(status = 'absent') as absent"),
                DB::raw("SUM(status = 'on_leave') as on_leave"),
                DB::raw("SUM(status = 'holiday') as holiday"),
                DB::raw('SUM(worked_minutes) as worked'),
                DB::raw('SUM(overtime_minutes) as ot'),
                DB::raw('SUM(late_minutes) as late_minutes'),
                DB::raw("SUM(approval_status = 'pending') as pending"))
            ->groupBy('employee_id')->with('employee:id,name,employee_code,designation')->get()
            ->map(fn ($r) => [
                'employee_code' => $r->employee?->employee_code,
                'name' => $r->employee?->name,
                'designation' => $r->employee?->designation,
                'present' => (int) $r->present,
                'late' => (int) $r->late,
                'half_day' => (int) $r->half_day,
                'absent' => (int) $r->absent,
                'on_leave' => (int) $r->on_leave,
                'hours' => round($r->worked / 60, 1),
                'overtime_hours' => round($r->ot / 60, 1),
                'pending' => (int) $r->pending,
            ])->sortBy('name')->values()->all();

        return $this->table('Attendance Report', "{$f['from']} to {$f['to']}", [
            ['key' => 'employee_code', 'label' => 'Code'],
            ['key' => 'name', 'label' => 'Employee'],
            ['key' => 'designation', 'label' => 'Designation'],
            ['key' => 'present', 'label' => 'Present', 'type' => 'number'],
            ['key' => 'late', 'label' => 'Late', 'type' => 'number'],
            ['key' => 'half_day', 'label' => 'Half Day', 'type' => 'number'],
            ['key' => 'absent', 'label' => 'Absent', 'type' => 'number'],
            ['key' => 'on_leave', 'label' => 'Leave', 'type' => 'number'],
            ['key' => 'hours', 'label' => 'Hours', 'type' => 'number'],
            ['key' => 'overtime_hours', 'label' => 'OT Hours', 'type' => 'number'],
        ], $rows, ['present', 'late', 'half_day', 'absent', 'on_leave', 'hours', 'overtime_hours']);
    }

    private function payroll(array $f): array
    {
        $rows = Payroll::with('employee:id,name,employee_code')
            ->whereDate('period_start', '<=', $f['to'])->whereDate('period_end', '>=', $f['from'])
            ->when($f['employee_id'] ?? null, fn ($q, $e) => $q->where('employee_id', $e))->get()
            ->map(fn ($p) => [
                'employee_code' => $p->employee?->employee_code,
                'name' => $p->employee?->name,
                'period' => $p->period_start->format('d M').' – '.$p->period_end->format('d M Y'),
                'wage_type' => ucfirst($p->wage_type),
                'payable_days' => $p->payable_days,
                'overtime_hours' => round($p->overtime_minutes / 60, 1),
                'gross' => $p->gross_earnings,
                'advance' => $p->advance_deduction,
                'other' => $p->other_deductions,
                'net' => $p->net_payable,
                'paid' => $p->paid_amount,
                'outstanding' => $p->outstanding,
                'status' => ucfirst(str_replace('_', ' ', $p->status)),
            ])->sortBy('name')->values()->all();

        return $this->table('Payroll Register', "{$f['from']} to {$f['to']}", [
            ['key' => 'employee_code', 'label' => 'Code'],
            ['key' => 'name', 'label' => 'Employee'],
            ['key' => 'period', 'label' => 'Period'],
            ['key' => 'wage_type', 'label' => 'Wage'],
            ['key' => 'payable_days', 'label' => 'Days', 'type' => 'number'],
            ['key' => 'overtime_hours', 'label' => 'OT Hrs', 'type' => 'number'],
            ['key' => 'gross', 'label' => 'Gross', 'type' => 'number', 'money' => true],
            ['key' => 'advance', 'label' => 'Advance Ded.', 'type' => 'number', 'money' => true],
            ['key' => 'other', 'label' => 'Other Ded.', 'type' => 'number', 'money' => true],
            ['key' => 'net', 'label' => 'Net Payable', 'type' => 'number', 'money' => true],
            ['key' => 'paid', 'label' => 'Paid', 'type' => 'number', 'money' => true],
            ['key' => 'outstanding', 'label' => 'Outstanding', 'type' => 'number', 'money' => true],
            ['key' => 'status', 'label' => 'Status'],
        ], $rows, ['payable_days', 'overtime_hours', 'gross', 'advance', 'other', 'net', 'paid', 'outstanding']);
    }

    private function sites(array $f): array
    {
        $rows = Site::when($f['site_id'] ?? null, fn ($q, $s) => $q->whereKey($s))->orderBy('name')->get()->map(function ($s) use ($f) {
            $x = SiteFinanceService::summary($s, $f['from'], $f['to']);

            return [
                'name' => $s->name,
                'client' => $s->client_name,
                'status' => ucfirst(str_replace('_', ' ', $s->status)),
                'revenue' => $x['revenue'],
                'labour' => $x['labour_cost'],
                'material' => (float) $x['expenses_by_category']['material'],
                'transport' => (float) $x['expenses_by_category']['transportation'],
                'other' => round($x['other_expenses'] - $x['expenses_by_category']['material'] - $x['expenses_by_category']['transportation'], 2),
                'total_cost' => $x['total_cost'],
                'profit' => $x['net_profit'],
                'margin' => $x['profit_margin'],
                'receivable' => $x['outstanding_receivable'],
            ];
        })->all();

        $report = $this->table('Site Profit & Loss', "{$f['from']} to {$f['to']}", [
            ['key' => 'name', 'label' => 'Site'],
            ['key' => 'client', 'label' => 'Client'],
            ['key' => 'status', 'label' => 'Status'],
            ['key' => 'revenue', 'label' => 'Revenue', 'type' => 'number', 'money' => true],
            ['key' => 'labour', 'label' => 'Labour', 'type' => 'number', 'money' => true],
            ['key' => 'material', 'label' => 'Material', 'type' => 'number', 'money' => true],
            ['key' => 'transport', 'label' => 'Transport', 'type' => 'number', 'money' => true],
            ['key' => 'other', 'label' => 'Other', 'type' => 'number', 'money' => true],
            ['key' => 'total_cost', 'label' => 'Total Cost', 'type' => 'number', 'money' => true],
            ['key' => 'profit', 'label' => 'Net Profit', 'type' => 'number', 'money' => true],
            ['key' => 'margin', 'label' => 'Margin %', 'type' => 'number'],
            ['key' => 'receivable', 'label' => 'Receivable', 'type' => 'number', 'money' => true],
        ], $rows, ['revenue', 'labour', 'material', 'transport', 'other', 'total_cost', 'profit', 'receivable']);
        $t = $report['totals'];
        $report['totals']['margin'] = $t['revenue'] > 0 ? round($t['profit'] / $t['revenue'] * 100, 2) : null;

        return $report;
    }

    private function performance(array $f): array
    {
        $rows = Employee::where('status', 'active')->orderBy('name')->get(['id', 'name', 'employee_code', 'designation'])
            ->map(function ($e) use ($f) {
                $a = Attendance::where('employee_id', $e->id)->whereBetween('date', [$f['from'], $f['to']])->get();
                $worked = $a->whereIn('status', ['present', 'late', 'overtime', 'half_day']);
                $expected = $a->whereNotIn('status', ['holiday', 'on_leave'])->count();
                $punched = $a->whereNotNull('punch_in_at');
                $inFence = $punched->where('punch_in_within_fence', true)->count();
                $fenced = $punched->whereNotNull('punch_in_within_fence')->count();

                return [
                    'employee_code' => $e->employee_code,
                    'name' => $e->name,
                    'designation' => $e->designation,
                    'days_worked' => $worked->sum('day_fraction'),
                    'attendance_rate' => $expected ? round($worked->count() / $expected * 100, 1) : null,
                    'punctuality' => $punched->count() ? round($punched->where('late_minutes', 0)->count() / $punched->count() * 100, 1) : null,
                    'avg_hours' => $punched->count() ? round($punched->avg('worked_minutes') / 60, 1) : 0,
                    'overtime_hours' => round($a->sum('overtime_minutes') / 60, 1),
                    'late_count' => $a->where('late_minutes', '>', 0)->count(),
                    'geofence_compliance' => $fenced ? round($inFence / $fenced * 100, 1) : null,
                ];
            })->sortByDesc('attendance_rate')->values()->all();

        return $this->table('Employee Performance', "{$f['from']} to {$f['to']}", [
            ['key' => 'employee_code', 'label' => 'Code'],
            ['key' => 'name', 'label' => 'Employee'],
            ['key' => 'designation', 'label' => 'Designation'],
            ['key' => 'days_worked', 'label' => 'Days Worked', 'type' => 'number'],
            ['key' => 'attendance_rate', 'label' => 'Attendance %', 'type' => 'number', 'percent' => true],
            ['key' => 'punctuality', 'label' => 'On-time %', 'type' => 'number', 'percent' => true],
            ['key' => 'avg_hours', 'label' => 'Avg Hrs/Day', 'type' => 'number'],
            ['key' => 'overtime_hours', 'label' => 'OT Hrs', 'type' => 'number'],
            ['key' => 'late_count', 'label' => 'Late', 'type' => 'number'],
            ['key' => 'geofence_compliance', 'label' => 'Geofence %', 'type' => 'number', 'percent' => true],
        ], $rows);
    }

    private function financial(array $f): array
    {
        $series = SiteFinanceService::timeseries(null, $f['from'], $f['to'], $f['group'] ?? 'month', $this->company(request())->id);
        $report = $this->table('Financial Summary', "{$f['from']} to {$f['to']}", [
            ['key' => 'period', 'label' => 'Period'],
            ['key' => 'revenue', 'label' => 'Revenue', 'type' => 'number', 'money' => true],
            ['key' => 'labour', 'label' => 'Labour Cost', 'type' => 'number', 'money' => true],
            ['key' => 'expenses', 'label' => 'Site Expenses', 'type' => 'number', 'money' => true],
            ['key' => 'profit', 'label' => 'Net Profit', 'type' => 'number', 'money' => true],
        ], $series, ['revenue', 'labour', 'expenses', 'profit']);

        $report['cashflow'] = [
            'client_receipts' => (float) ClientPayment::whereBetween('received_on', [$f['from'], $f['to']])->sum('amount'),
            'salaries_paid' => (float) EmployeePayment::whereBetween('paid_on', [$f['from'], $f['to']])->sum('amount'),
            'advances_given' => (float) EmployeeAdvance::whereBetween('given_on', [$f['from'], $f['to']])->sum('amount'),
            'site_expenses' => (float) SiteExpense::whereBetween('expense_date', [$f['from'], $f['to']])->sum('amount'),
        ];
        $report['cashflow']['net_cash'] = round($report['cashflow']['client_receipts'] - $report['cashflow']['salaries_paid'] - $report['cashflow']['advances_given'] - $report['cashflow']['site_expenses'], 2);
        $report['expense_categories'] = SiteExpense::whereBetween('expense_date', [$f['from'], $f['to']])
            ->select('category', DB::raw('SUM(amount) as total'))->groupBy('category')->get();

        return $report;
    }

    private function siteCash(array $f): array
    {
        $cf = SiteFinanceService::cashflow($this->company(request())->id, $f['from'], $f['to'], $f['site_id'] ?? null);
        $rows = collect($cf['rows'])->map(fn ($r) => [
            'name' => $r['site']['name'], 'client' => $r['site']['client_name'],
            'received' => $r['received'], 'wages_paid' => $r['wages_paid'], 'advances' => $r['advances'], 'expenses' => $r['expenses'],
            'net_balance' => $r['net_balance'], 'wages_unpaid' => $r['wages_unpaid'],
        ])->all();

        return $this->table('Site Wages & Cash Balance', "{$f['from']} to {$f['to']}", [
            ['key' => 'name', 'label' => 'Site'],
            ['key' => 'client', 'label' => 'Client'],
            ['key' => 'received', 'label' => 'Client Received', 'type' => 'number', 'money' => true],
            ['key' => 'wages_paid', 'label' => 'Wages Paid', 'type' => 'number', 'money' => true],
            ['key' => 'advances', 'label' => 'Advances', 'type' => 'number', 'money' => true],
            ['key' => 'expenses', 'label' => 'Expenses', 'type' => 'number', 'money' => true],
            ['key' => 'net_balance', 'label' => 'Net Balance', 'type' => 'number', 'money' => true],
            ['key' => 'wages_unpaid', 'label' => 'Wages Unpaid', 'type' => 'number', 'money' => true],
        ], $rows, ['received', 'wages_paid', 'advances', 'expenses', 'net_balance', 'wages_unpaid']);
    }

    private function advances(array $f): array
    {
        $rows = EmployeeAdvance::with('employee:id,name,employee_code')
            ->select('employee_id', DB::raw('SUM(amount) as given'), DB::raw('SUM(recovered_amount) as recovered'), DB::raw('COUNT(*) as count'), DB::raw('MAX(given_on) as last_given'))
            ->groupBy('employee_id')->get()
            ->map(fn ($r) => [
                'employee_code' => $r->employee?->employee_code,
                'name' => $r->employee?->name,
                'count' => (int) $r->count,
                'given' => (float) $r->given,
                'recovered' => (float) $r->recovered,
                'balance' => round($r->given - $r->recovered, 2),
                'last_given' => $r->last_given,
            ])->sortByDesc('balance')->values()->all();

        return $this->table('Advance Balances', 'All time', [
            ['key' => 'employee_code', 'label' => 'Code'],
            ['key' => 'name', 'label' => 'Employee'],
            ['key' => 'count', 'label' => 'Advances', 'type' => 'number'],
            ['key' => 'given', 'label' => 'Given', 'type' => 'number', 'money' => true],
            ['key' => 'recovered', 'label' => 'Recovered', 'type' => 'number', 'money' => true],
            ['key' => 'balance', 'label' => 'Outstanding', 'type' => 'number', 'money' => true],
            ['key' => 'last_given', 'label' => 'Last Given'],
        ], $rows, ['count', 'given', 'recovered', 'balance']);
    }

    private function table(string $title, string $subtitle, array $columns, array $rows, array $sumKeys = []): array
    {
        $totals = null;
        if ($sumKeys) {
            $totals = [];
            foreach ($sumKeys as $k) {
                $totals[$k] = round(array_sum(array_map(fn ($r) => (float) ($r[$k] ?? 0), $rows)), 2);
            }
        }

        return compact('title', 'subtitle', 'columns', 'rows', 'totals');
    }

    private function export(Request $request, array $report, string $format)
    {
        $company = $this->company($request);
        $filename = Str::slug($report['title'].' '.$report['subtitle']).'.'.$format;

        if ($format === 'xlsx') {
            return Excel::download(new TableExport($report['columns'], $report['rows'], $report['title'], $report['totals']), $filename);
        }

        return Pdf::loadView('reports.table', $report + ['company' => $company->name, 'logo' => $company->logoDataUri(), 'timezone' => $company->timezone])
            ->setPaper('a4', count($report['columns']) > 7 ? 'landscape' : 'portrait')
            ->download($filename);
    }
}
