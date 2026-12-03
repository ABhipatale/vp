<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\EmployeePayment;
use App\Models\Payroll;
use App\Services\AuditLogger;
use App\Services\PayrollService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PayrollController extends Controller
{
    public function index(Request $request)
    {
        $f = $request->validate(['month' => ['nullable', 'date_format:Y-m'], 'from' => ['nullable', 'date'], 'to' => ['nullable', 'date', 'after_or_equal:from']]);
        $month = $f['month'] ?? now($this->company($request)->timezone)->format('Y-m');
        $rows = Payroll::with('employee:id,name,employee_code,designation')
            ->when(isset($f['from'], $f['to']),
                fn ($q) => $q->whereDate('period_start', '<=', $f['to'])->whereDate('period_end', '>=', $f['from']),
                fn ($q) => $q->where('month', $month))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('search'), fn ($q, $s) => $q->whereHas('employee', fn ($e) => $e->where('name', 'like', "%$s%")->orWhere('employee_code', 'like', "%$s%")))
            ->get()->sortBy('employee.name')->values();

        return response()->json([
            'month' => $month,
            'data' => $rows,
            'totals' => [
                'gross' => round($rows->sum('gross_earnings'), 2),
                'advance_deduction' => round($rows->sum('advance_deduction'), 2),
                'other_deductions' => round($rows->sum('other_deductions'), 2),
                'net_payable' => round($rows->sum('net_payable'), 2),
                'paid' => round($rows->sum('paid_amount'), 2),
                'outstanding' => round($rows->sum('outstanding'), 2),
                'employees' => $rows->count(),
                'draft' => $rows->where('status', 'draft')->count(),
            ],
            'missing' => Employee::where('status', 'active')->whereDoesntHave('payrolls', fn ($q) => $q->where('month', $month))->count(),
        ]);
    }

    /** Generate / refresh draft payroll for all (or selected) employees. */
    public function generate(Request $request)
    {
        $company = $this->company($request);
        $data = $request->validate([
            'month' => ['required', 'date_format:Y-m'],
            'employee_ids' => ['nullable', 'array'],
            'employee_ids.*' => [Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
        ]);
        $service = PayrollService::for($company);
        $employees = Employee::with('salary')->where('status', 'active')
            ->when($data['employee_ids'] ?? null, fn ($q, $ids) => $q->whereIn('id', $ids))->get();

        $generated = 0;
        $skipped = [];
        foreach ($employees as $employee) {
            if (! $employee->salary) {
                $skipped[] = $employee->name.' ('.__('no salary structure').')';
                continue;
            }
            $existing = Payroll::where('employee_id', $employee->id)->where('month', $data['month'])->orderByDesc('id')->first();
            if ($existing && $existing->status !== 'draft') {
                $skipped[] = $employee->name.' ('.__('already finalized').')';
                continue;
            }
            try {
                $service->calculate($employee, $data['month']);
                $generated++;
            } catch (\Illuminate\Validation\ValidationException $e) {
                $skipped[] = $employee->name.' ('.collect($e->errors())->flatten()->first().')';
            }
        }
        AuditLogger::log('payroll.generated', null, null, ['month' => $data['month'], 'count' => $generated]);

        return response()->json(['message' => __('Payroll calculated for :count employee(s).', ['count' => $generated]), 'generated' => $generated, 'skipped' => $skipped]);
    }

    public function show(Payroll $payroll)
    {
        return response()->json($payroll->load(['employee', 'items', 'payments', 'recoveries.advance']));
    }

    /**
     * Edit a draft settlement after it was calculated: add / change / remove bonus (+) and deduction (−) lines.
     * Body: { adjustments: [{ label, amount }] } — positive amount = bonus, negative = deduction.
     */
    public function update(Request $request, Payroll $payroll)
    {
        $data = $request->validate([
            'adjustments' => ['present', 'array', 'max:20'],
            'adjustments.*.label' => ['required', 'string', 'max:80'],
            'adjustments.*.amount' => ['required', 'numeric', 'not_in:0', 'between:-10000000,10000000'],
        ]);
        if ($payroll->status !== 'draft') {
            return response()->json(['message' => __('Only draft payrolls can be edited. Reopen it first.')], 422);
        }
        $old = $payroll->adjustments;
        $payroll->adjustments = collect($data['adjustments'])->map(fn ($a) => ['label' => trim($a['label']), 'amount' => round((float) $a['amount'], 2)])->all() ?: null;
        $payroll->save();
        $updated = PayrollService::for($this->company($request))->calculateRange($payroll->employee, $payroll->period_start->toDateString(), $payroll->period_end->toDateString());
        AuditLogger::log('payroll.adjusted', $updated, ['adjustments' => $old], ['adjustments' => $updated->adjustments]);

        return response()->json($updated);
    }

    public function finalize(Request $request, Payroll $payroll)
    {
        return response()->json(PayrollService::for($this->company($request))->finalize($payroll, $request->user()->id));
    }

    public function finalizeAll(Request $request)
    {
        $data = $request->validate(['month' => ['required', 'date_format:Y-m']]);
        $service = PayrollService::for($this->company($request));
        $count = 0;
        Payroll::where('month', $data['month'])->where('status', 'draft')->get()->each(function ($p) use ($service, $request, &$count) {
            $service->finalize($p, $request->user()->id);
            $count++;
        });

        return response()->json(['message' => __(':count payroll(s) finalized', ['count' => $count])]);
    }

    public function reopen(Request $request, Payroll $payroll)
    {
        return response()->json(PayrollService::for($this->company($request))->reopen($payroll));
    }

    public function pay(Request $request, Payroll $payroll)
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'paid_on' => ['required', 'date'],
            'payment_method' => ['required', Rule::in(['cash', 'bank_transfer', 'upi', 'cheque', 'other'])],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
        PayrollService::for($this->company($request))->recordPayment($payroll, $data, $request->user()->id);

        return response()->json($payroll->fresh(['employee', 'items', 'payments']));
    }

    public function payments(Request $request)
    {
        return response()->json(
            EmployeePayment::with(['employee:id,name,employee_code', 'payroll:id,month,period_start,period_end'])
                ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
                ->when($request->query('from'), fn ($q, $d) => $q->whereDate('paid_on', '>=', $d))
                ->when($request->query('to'), fn ($q, $d) => $q->whereDate('paid_on', '<=', $d))
                ->latest('paid_on')->latest()->paginate($this->perPage($request))
        );
    }

    /** Complete employee statement: earnings, advances, recoveries, payments, running balance. */
    public function statement(Request $request, Employee $employee)
    {
        $payrolls = Payroll::where('employee_id', $employee->id)->where('status', '!=', 'draft')->orderBy('month')->get();
        $advances = EmployeeAdvance::where('employee_id', $employee->id)->orderBy('given_on')->get();
        $payments = EmployeePayment::where('employee_id', $employee->id)->orderBy('paid_on')->get();

        $entries = collect()
            ->merge($payrolls->map(fn ($p) => ['date' => $p->period_end->format('Y-m-d'), 'type' => 'salary', 'description' => "Net salary {$p->month} (gross ".number_format($p->gross_earnings, 2).', advance recovered '.number_format($p->advance_deduction, 2).')', 'credit' => $p->net_payable, 'debit' => 0]))
            ->merge($payments->map(fn ($p) => ['date' => $p->paid_on->format('Y-m-d'), 'type' => 'payment', 'description' => 'Salary paid ('.str_replace('_', ' ', $p->payment_method).($p->reference ? ", ref {$p->reference}" : '').')', 'credit' => 0, 'debit' => $p->amount]))
            ->sortBy('date')->values();

        $balance = 0;
        $entries = $entries->map(function ($e) use (&$balance) {
            $balance = round($balance + $e['credit'] - $e['debit'], 2);

            return $e + ['balance' => $balance];
        });

        return response()->json([
            'employee' => $employee->only(['id', 'name', 'employee_code', 'designation', 'phone']),
            'summary' => [
                'total_earned' => round($payrolls->sum('gross_earnings'), 2),
                'total_advances' => round($advances->sum('amount'), 2),
                'advances_recovered' => round($advances->sum('recovered_amount'), 2),
                'outstanding_advance' => round($advances->sum('balance'), 2),
                'other_deductions' => round($payrolls->sum('other_deductions'), 2),
                'net_payable' => round($payrolls->sum('net_payable'), 2),
                'total_paid' => round($payments->sum('amount'), 2),
                'salary_outstanding' => round($payrolls->sum('net_payable') - $payments->where('payroll_id', '!=', null)->sum('amount'), 2),
            ],
            'entries' => $entries,
            'advances' => $advances,
            'payrolls' => $payrolls,
        ]);
    }
}
