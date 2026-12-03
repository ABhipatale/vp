<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\ClientPayment;
use App\Models\EmployeeAdvance;
use App\Models\SiteExpense;
use App\Services\AuditLogger;
use App\Services\Notifier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Employee advances, site expenses and client payments. */
class LedgerController extends Controller
{
    private const METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'other'];

    // ---------- Advances
    public function advances(Request $request)
    {
        $q = EmployeeAdvance::with(['employee:id,name,employee_code', 'site:id,name'])
            ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
            ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('given_on', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('given_on', '<=', $d))
            ->when($request->query('search'), fn ($q, $s) => $q->whereHas('employee', fn ($e) => $e->where('name', 'like', "%$s%")))
            ->latest('given_on')->latest();

        $totals = EmployeeAdvance::selectRaw('COALESCE(SUM(amount),0) total, COALESCE(SUM(recovered_amount),0) recovered')->first();
        $balances = EmployeeAdvance::with('employee:id,name,employee_code')->where('status', '!=', 'recovered')
            ->select('employee_id', DB::raw('SUM(amount - recovered_amount) as balance'), DB::raw('COUNT(*) as count'))
            ->groupBy('employee_id')->orderByDesc('balance')->get();

        return response()->json([
            'list' => $q->paginate($this->perPage($request)),
            'totals' => ['given' => (float) $totals->total, 'recovered' => (float) $totals->recovered, 'outstanding' => round($totals->total - $totals->recovered, 2)],
            'balances' => $balances,
        ]);
    }

    public function storeAdvance(Request $request)
    {
        $data = $this->advanceRules($request);
        $advance = EmployeeAdvance::create($data + ['created_by' => $request->user()->id, 'status' => 'outstanding']);
        AuditLogger::log('advance.created', $advance, null, $data);
        if ($advance->employee->user_id) {
            Notifier::user($advance->employee->user_id, 'advance.given', __('Advance of :amount recorded', ['amount' => number_format($advance->amount, 2)]), $advance->notes, [], $advance->company_id);
        }

        return response()->json($advance->load('employee:id,name'), 201);
    }

    public function updateAdvance(Request $request, EmployeeAdvance $advance)
    {
        $data = $this->advanceRules($request);
        if ($advance->recovered_amount > 0 && (float) $data['amount'] < $advance->recovered_amount) {
            throw ValidationException::withMessages(['amount' => __('Amount cannot be less than the already recovered :amount', ['amount' => number_format($advance->recovered_amount, 2)])]);
        }
        $advance->fill($data);
        $advance->refreshStatus();
        AuditLogger::changes('advance.updated', $advance);
        $advance->save();

        return response()->json($advance->load('employee:id,name'));
    }

    public function destroyAdvance(EmployeeAdvance $advance)
    {
        if ($advance->recovered_amount > 0) {
            throw ValidationException::withMessages(['advance' => __('This advance has recoveries in payroll and cannot be deleted.')]);
        }
        AuditLogger::log('advance.deleted', $advance, $advance->toArray());
        $advance->delete();

        return response()->json(['message' => __('Advance deleted')]);
    }

    private function advanceRules(Request $request): array
    {
        $cid = $this->company($request)->id;

        return $request->validate([
            'employee_id' => ['required', Rule::exists('employees', 'id')->where('company_id', $cid)->whereNull('deleted_at')],
            'site_id' => ['nullable', Rule::exists('sites', 'id')->where('company_id', $cid)->whereNull('deleted_at')],
            'amount' => ['required', 'numeric', 'min:1', 'max:10000000'],
            'given_on' => ['required', 'date', 'before_or_equal:today'],
            'payment_method' => ['required', Rule::in(self::METHODS)],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
    }

    // ---------- Site expenses
    public function expenses(Request $request)
    {
        $base = SiteExpense::query()
            ->when($request->query('site_id'), fn ($q, $s) => $q->where('site_id', $s))
            ->when($request->query('category'), fn ($q, $c) => $q->where('category', $c))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('expense_date', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('expense_date', '<=', $d))
            ->when($request->query('search'), fn ($q, $s) => $q->where(fn ($q) => $q->where('vendor', 'like', "%$s%")->orWhere('description', 'like', "%$s%")));

        return response()->json([
            'list' => (clone $base)->with('site:id,name')->latest('expense_date')->latest()->paginate($this->perPage($request))
                ->through(fn ($e) => $e->setAttribute('receipt_url', $e->receipt_path ? Storage::disk('public')->url($e->receipt_path) : null)),
            'by_category' => (clone $base)->select('category', DB::raw('SUM(amount) as total'))->groupBy('category')->pluck('total', 'category'),
            'total' => (float) (clone $base)->sum('amount'),
        ]);
    }

    public function storeExpense(Request $request)
    {
        $data = $this->expenseRules($request);
        $data = $this->handleReceipt($request, $data);
        $expense = SiteExpense::create($data + ['created_by' => $request->user()->id]);
        AuditLogger::log('expense.created', $expense, null, $data);

        return response()->json($expense->load('site:id,name'), 201);
    }

    public function updateExpense(Request $request, SiteExpense $expense)
    {
        $data = $this->handleReceipt($request, $this->expenseRules($request));
        $expense->fill($data);
        AuditLogger::changes('expense.updated', $expense);
        $expense->save();

        return response()->json($expense->load('site:id,name'));
    }

    public function destroyExpense(SiteExpense $expense)
    {
        AuditLogger::log('expense.deleted', $expense, $expense->toArray());
        if ($expense->receipt_path) {
            Storage::disk('public')->delete($expense->receipt_path);
        }
        $expense->delete();

        return response()->json(['message' => __('Expense deleted')]);
    }

    private function expenseRules(Request $request): array
    {
        return $request->validate([
            'site_id' => ['required', Rule::exists('sites', 'id')->where('company_id', $this->company($request)->id)->whereNull('deleted_at')],
            'category' => ['required', Rule::in(['material', 'transportation', 'equipment', 'subcontractor', 'other'])],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:100000000'],
            'expense_date' => ['required', 'date', 'before_or_equal:today'],
            'vendor' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:255'],
            'reference' => ['nullable', 'string', 'max:120'],
            // Secure upload: whitelisted types, size-capped, stored with random name
            'receipt' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
        ]);
    }

    private function handleReceipt(Request $request, array $data): array
    {
        unset($data['receipt']);
        if ($request->hasFile('receipt')) {
            $data['receipt_path'] = $request->file('receipt')->store('receipts/'.$this->company($request)->id, 'public');
        }

        return $data;
    }

    // ---------- Client payments
    public function clientPayments(Request $request)
    {
        $base = ClientPayment::query()
            ->when($request->query('site_id'), fn ($q, $s) => $q->where('site_id', $s))
            ->when($request->query('payment_type'), fn ($q, $t) => $q->where('payment_type', $t))
            ->when($request->query('from'), fn ($q, $d) => $q->whereDate('received_on', '>=', $d))
            ->when($request->query('to'), fn ($q, $d) => $q->whereDate('received_on', '<=', $d));

        return response()->json([
            'list' => (clone $base)->with('site:id,name,client_name')->latest('received_on')->latest()->paginate($this->perPage($request)),
            'total' => (float) (clone $base)->sum('amount'),
        ]);
    }

    public function storeClientPayment(Request $request)
    {
        $data = $this->clientPaymentRules($request);
        $p = ClientPayment::create($data + ['created_by' => $request->user()->id]);
        AuditLogger::log('client_payment.created', $p, null, $data);

        return response()->json($p->load('site:id,name'), 201);
    }

    public function updateClientPayment(Request $request, ClientPayment $clientPayment)
    {
        $clientPayment->fill($this->clientPaymentRules($request));
        AuditLogger::changes('client_payment.updated', $clientPayment);
        $clientPayment->save();

        return response()->json($clientPayment->load('site:id,name'));
    }

    public function destroyClientPayment(ClientPayment $clientPayment)
    {
        AuditLogger::log('client_payment.deleted', $clientPayment, $clientPayment->toArray());
        $clientPayment->delete();

        return response()->json(['message' => __('Payment deleted')]);
    }

    private function clientPaymentRules(Request $request): array
    {
        return $request->validate([
            'site_id' => ['required', Rule::exists('sites', 'id')->where('company_id', $this->company($request)->id)->whereNull('deleted_at')],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:1000000000'],
            'received_on' => ['required', 'date', 'before_or_equal:today'],
            'payment_type' => ['required', Rule::in(['advance', 'milestone', 'running_bill', 'final', 'other'])],
            'payment_method' => ['required', Rule::in(self::METHODS)],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);
    }
}
