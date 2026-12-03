<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Payroll;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\PayrollService;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Day-basis wages (हजेरी): every employee has their own daily rate; wages are settled for any date range.
 */
class WageController extends Controller
{
    private function range(Request $request, int $maxDays = 62): array
    {
        $tz = $this->company($request)->timezone;
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'site_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $to = Carbon::parse($data['to'] ?? now($tz)->toDateString(), $tz);
        $from = Carbon::parse($data['from'] ?? $to->copy()->startOfWeek()->toDateString(), $tz);
        if ($from->diffInDays($to) + 1 > $maxDays) {
            throw ValidationException::withMessages(['from' => __('Please choose a range of up to :days days.', ['days' => $maxDays])]);
        }

        return [$from->toDateString(), $to->toDateString(), $data['site_id'] ?? null, $data['search'] ?? null];
    }

    private function employees(?int $siteId, ?string $search)
    {
        return Employee::with(['salary', 'activeAssignment.site:id,name'])
            ->where('status', 'active')
            ->when($siteId, fn ($q) => $q->whereHas('activeAssignment', fn ($a) => $a->where('site_id', $siteId)))
            ->when($search, fn ($q, $s) => $q->where(fn ($q) => $q->where('name', 'like', "%$s%")->orWhere('employee_code', 'like', "%$s%")))
            ->orderBy('name')->get();
    }

    private function rateOf(Employee $e, AttendanceService $svc): float
    {
        $s = $e->salary;

        return $s ? $svc->perDayRate($s->wage_type, (float) $s->daily_rate, (float) $s->monthly_salary) : 0;
    }

    /** हजेरी पत्रक: workers × dates grid with each day's status and earning. */
    public function register(Request $request)
    {
        [$from, $to, $siteId, $search] = $this->range($request);
        $company = $this->company($request);
        $svc = AttendanceService::for($company);
        $employees = $this->employees($siteId, $search);
        $dates = collect(CarbonPeriod::create($from, $to))->map(fn ($d) => $d->toDateString())->values();
        $weeklyOff = (array) $company->setting('weekly_off');

        $att = Attendance::whereIn('employee_id', $employees->pluck('id'))
            ->whereBetween('date', [$from, $to])
            ->when($siteId, fn ($q) => $q->where('site_id', $siteId))
            ->get(['id', 'employee_id', 'date', 'status', 'approval_status', 'day_fraction', 'labour_cost', 'overtime_amount', 'wage_override', 'wage_note', 'worked_minutes', 'overtime_minutes', 'punch_in_at', 'punch_out_at'])
            ->groupBy('employee_id');

        $dayTotals = $dates->mapWithKeys(fn ($d) => [$d => ['present' => 0, 'amount' => 0]])->all();

        $rows = $employees->map(function (Employee $e) use ($att, $svc, &$dayTotals) {
            $rate = $this->rateOf($e, $svc);
            $days = [];
            $tot = ['days' => 0, 'half' => 0, 'absent' => 0, 'ot_minutes' => 0, 'earned' => 0, 'pending' => 0];
            foreach ($att->get($e->id, collect()) as $a) {
                $d = $a->date->format('Y-m-d');
                $open = $a->punch_in_at && ! $a->punch_out_at;
                $approved = $a->approval_status === 'approved';
                $amount = $approved ? (float) $a->labour_cost : 0;
                $days[$d] = [
                    'id' => $a->id,
                    'overtime_amount' => (float) $a->overtime_amount,
                    'wage_override' => $a->wage_override,
                    'wage_note' => $a->wage_note,
                    'status' => $open ? 'working' : $a->status,
                    'approval' => $a->approval_status,
                    'fraction' => (float) $a->day_fraction,
                    'amount' => round($amount, 2),
                    'ot_minutes' => (int) $a->overtime_minutes,
                ];
                if ($approved) {
                    $tot['days'] += (float) $a->day_fraction;
                    $tot['ot_minutes'] += (int) $a->overtime_minutes;
                    $tot['earned'] += $amount;
                    $dayTotals[$d]['amount'] += $amount;
                    if ($a->day_fraction > 0) {
                        $dayTotals[$d]['present']++;
                    }
                } else {
                    $tot['pending']++;
                }
                $tot['half'] += $a->status === 'half_day' ? 1 : 0;
                $tot['absent'] += $a->status === 'absent' ? 1 : 0;
            }
            $tot['earned'] = round($tot['earned'], 2);
            $tot['ot_hours'] = round($tot['ot_minutes'] / 60, 1);

            return [
                'employee' => $e->only(['id', 'name', 'employee_code', 'designation']),
                'site' => $e->activeAssignment?->site?->name,
                'wage_type' => $e->salary?->wage_type,
                'rate' => round($rate, 2),
                'days' => (object) $days,
                'totals' => $tot,
            ];
        })->values();

        if (in_array($request->query('export'), ['xlsx', 'pdf'], true)) {
            return $this->exportRegister($request, $from, $to, $dates, $rows);
        }

        return response()->json([
            'from' => $from, 'to' => $to,
            'dates' => $dates->map(fn ($d) => ['date' => $d, 'weekly_off' => in_array(Carbon::parse($d)->dayOfWeek, $weeklyOff), ...$dayTotals[$d]]),
            'rows' => $rows,
            'totals' => [
                'employees' => $rows->count(),
                'man_days' => round($rows->sum('totals.days'), 1),
                'earned' => round($rows->sum('totals.earned'), 2),
                'ot_hours' => round($rows->sum('totals.ot_hours'), 1),
                'pending' => $rows->sum('totals.pending'),
            ],
        ]);
    }

    private function exportRegister(Request $request, string $from, string $to, $dates, $rows)
    {
        $mark = fn ($c) => match (true) {
            ! $c => '',
            $c['status'] === 'working' => 'W',
            $c['approval'] === 'pending' => '?',
            $c['fraction'] >= 1 => 'P',
            $c['fraction'] > 0 => '½',
            $c['status'] === 'on_leave' => 'L',
            $c['status'] === 'holiday' => 'H',
            default => 'A',
        };
        $columns = [['key' => 'code', 'label' => 'Code'], ['key' => 'name', 'label' => 'Name'], ['key' => 'rate', 'label' => 'Rate/day', 'type' => 'number']];
        foreach ($dates as $d) {
            $columns[] = ['key' => "d$d", 'label' => Carbon::parse($d)->format('d')];
        }
        $columns[] = ['key' => 'days', 'label' => 'Days', 'type' => 'number'];
        $columns[] = ['key' => 'ot', 'label' => 'OT h', 'type' => 'number'];
        $columns[] = ['key' => 'earned', 'label' => 'Earned', 'type' => 'number'];

        $data = $rows->map(function ($r) use ($dates, $mark) {
            $row = ['code' => $r['employee']['employee_code'], 'name' => $r['employee']['name'], 'rate' => (float) $r['rate']];
            $cells = (array) $r['days'];
            foreach ($dates as $d) {
                $row["d$d"] = $mark($cells[$d] ?? null);
            }

            return $row + ['days' => (float) $r['totals']['days'], 'ot' => (float) $r['totals']['ot_hours'], 'earned' => (float) $r['totals']['earned']];
        })->all();
        $totals = ['days' => round($rows->sum('totals.days'), 1), 'ot' => round($rows->sum('totals.ot_hours'), 1), 'earned' => round($rows->sum('totals.earned'), 2)];
        $title = 'Hajari Register (Wage Register)';
        $subtitle = Carbon::parse($from)->format('d M Y').' to '.Carbon::parse($to)->format('d M Y').' · P=Present ½=Half A=Absent L=Leave H=Holiday ?=Pending';
        $filename = 'hajari-register-'.$from.'-to-'.$to.'.'.$request->query('export');
        $company = $this->company($request);

        if ($request->query('export') === 'xlsx') {
            return \Maatwebsite\Excel\Facades\Excel::download(new \App\Exports\TableExport($columns, $data, 'Hajari Register', $totals), $filename);
        }

        return \Barryvdh\DomPDF\Facade\Pdf::loadView('reports.table', ['title' => $title, 'subtitle' => $subtitle, 'columns' => $columns, 'rows' => $data, 'totals' => $totals, 'company' => $company->name, 'logo' => $company->logoDataUri(), 'timezone' => $company->timezone])
            ->setPaper('a4', 'landscape')->download($filename);
    }

    /** Settlement view: per worker earned in range, advance balance, already-settled status, payable now. */
    public function summary(Request $request)
    {
        [$from, $to, $siteId, $search] = $this->range($request, 400);
        $company = $this->company($request);
        $svc = AttendanceService::for($company);
        $employees = $this->employees($siteId, $search);
        $ids = $employees->pluck('id');

        $earned = Attendance::whereIn('employee_id', $ids)->whereBetween('date', [$from, $to])->where('approval_status', 'approved')
            ->select('employee_id', DB::raw('SUM(day_fraction) as days'), DB::raw('SUM(labour_cost) as amount'), DB::raw('SUM(overtime_minutes) as ot'))
            ->groupBy('employee_id')->get()->keyBy('employee_id');
        $pending = Attendance::whereIn('employee_id', $ids)->whereBetween('date', [$from, $to])->where('approval_status', 'pending')
            ->select('employee_id', DB::raw('COUNT(*) as c'))->groupBy('employee_id')->pluck('c', 'employee_id');
        $advances = EmployeeAdvance::whereIn('employee_id', $ids)->where('status', '!=', 'recovered')
            ->select('employee_id', DB::raw('SUM(amount - recovered_amount) as bal'))->groupBy('employee_id')->pluck('bal', 'employee_id');
        $settlements = Payroll::whereIn('employee_id', $ids)->whereDate('period_start', '<=', $to)->whereDate('period_end', '>=', $from)
            ->orderBy('period_start')->get()->groupBy('employee_id');
        $lastSettled = Payroll::whereIn('employee_id', $ids)->where('status', '!=', 'draft')
            ->select('employee_id', DB::raw('MAX(period_end) as last_to'))->groupBy('employee_id')->pluck('last_to', 'employee_id');

        $rows = $employees->map(function (Employee $e) use ($earned, $pending, $advances, $settlements, $lastSettled, $svc, $from, $to) {
            $own = $settlements->get($e->id, collect());
            $exact = $own->first(fn ($p) => $p->period_start->toDateString() === $from && $p->period_end->toDateString() === $to);
            $state = $exact ? $exact->status : ($own->isNotEmpty() ? 'overlap' : 'unsettled');
            $amount = round((float) ($earned[$e->id]->amount ?? 0), 2);

            return [
                'employee' => $e->only(['id', 'name', 'employee_code', 'designation']),
                'site' => $e->activeAssignment?->site?->name,
                'wage_type' => $e->salary?->wage_type,
                'rate' => round($this->rateOf($e, $svc), 2),
                'has_salary' => (bool) $e->salary,
                'days' => round((float) ($earned[$e->id]->days ?? 0), 1),
                'ot_hours' => round(((int) ($earned[$e->id]->ot ?? 0)) / 60, 1),
                'earned' => $amount,
                'pending_days' => (int) ($pending[$e->id] ?? 0),
                'advance_balance' => round((float) ($advances[$e->id] ?? 0), 2),
                'last_settled_to' => $lastSettled[$e->id] ?? null,
                'state' => $state,
                'payroll' => $exact ? $exact->only(['id', 'status', 'gross_earnings', 'advance_deduction', 'other_deductions', 'net_payable', 'paid_amount', 'outstanding']) : null,
                'overlaps' => $own->filter(fn ($p) => $p !== $exact)->map(fn ($p) => ['id' => $p->id, 'from' => $p->period_start->toDateString(), 'to' => $p->period_end->toDateString(), 'status' => $p->status])->values(),
            ];
        })->values();

        return response()->json([
            'from' => $from, 'to' => $to,
            'rows' => $rows,
            'totals' => [
                'earned' => round($rows->sum('earned'), 2),
                'man_days' => round($rows->sum('days'), 1),
                'unsettled' => $rows->where('state', 'unsettled')->where('earned', '>', 0)->count(),
                'net_payable' => round($rows->sum(fn ($r) => $r['payroll']['net_payable'] ?? 0), 2),
                'paid' => round($rows->sum(fn ($r) => $r['payroll']['paid_amount'] ?? 0), 2),
                'outstanding' => round($rows->sum(fn ($r) => $r['payroll']['outstanding'] ?? 0), 2),
                'pending_days' => $rows->sum('pending_days'),
            ],
        ]);
    }

    /** Prepare (or refresh) draft settlements for the chosen workers and date range. */
    public function prepare(Request $request)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
            'employee_ids' => ['required', 'array', 'min:1', 'max:500'],
            'employee_ids.*' => [Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
        ]);
        $service = PayrollService::for($company);
        $done = [];
        $skipped = [];
        foreach (Employee::with('salary')->whereIn('id', $data['employee_ids'])->get() as $e) {
            try {
                $done[] = $service->calculateRange($e, $data['from'], $data['to'])->id;
            } catch (ValidationException $ex) {
                $skipped[] = ['employee' => $e->name, 'reason' => collect($ex->errors())->flatten()->first()];
            }
        }
        AuditLogger::log('payroll.prepared', null, null, ['from' => $data['from'], 'to' => $data['to'], 'count' => count($done)]);

        return response()->json([
            'message' => __('Settlement prepared for :count worker(s).', ['count' => count($done)]),
            'payroll_ids' => $done,
            'skipped' => $skipped,
        ]);
    }

    /** Finalize + record full payment in one step (common for daily-wage settlement). */
    public function settle(Request $request, Payroll $payroll)
    {
        $data = $request->validate([
            'paid_on' => ['required', 'date', 'before_or_equal:today'],
            'payment_method' => ['required', Rule::in(['cash', 'bank_transfer', 'upi', 'cheque', 'other'])],
            'reference' => ['nullable', 'string', 'max:120'],
        ]);
        $service = PayrollService::for($this->company($request));
        DB::transaction(function () use ($service, $payroll, $data, $request) {
            if ($payroll->status === 'draft') {
                $payroll = $service->finalize($payroll, $request->user()->id);
            }
            if ($payroll->outstanding > 0) {
                $service->recordPayment($payroll, $data + ['amount' => $payroll->outstanding], $request->user()->id);
            }
        });

        return response()->json($payroll->fresh(['employee', 'items', 'payments']));
    }
}
