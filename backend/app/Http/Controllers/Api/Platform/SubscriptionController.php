<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(
            Subscription::with(['company:id,name,status', 'plan:id,name'])
                ->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->when($request->query('company_id'), fn ($q, $c) => $q->where('company_id', $c))
                ->latest()->paginate($this->perPage($request))
        );
    }

    /** Create a new subscription period (renewal, upgrade or downgrade). */
    public function store(Request $request)
    {
        $data = $request->validate([
            'company_id' => ['required', 'exists:companies,id'],
            'plan_id' => ['required', 'exists:plans,id'],
            'status' => ['required', Rule::in(['trial', 'active', 'past_due', 'cancelled', 'expired'])],
            'billing_cycle' => ['required', Rule::in(['monthly', 'yearly'])],
            'amount' => ['nullable', 'numeric', 'min:0'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'mark_paid' => ['boolean'],
            'payment_reference' => ['nullable', 'string', 'max:120'],
        ]);
        $plan = Plan::find($data['plan_id']);
        $data['amount'] ??= $data['billing_cycle'] === 'yearly' ? $plan->price_yearly : $plan->price_monthly;
        $data['paid_at'] = ! empty($data['mark_paid']) ? now() : null;
        unset($data['mark_paid']);

        // Close previous open subscriptions
        Subscription::where('company_id', $data['company_id'])->whereIn('status', ['trial', 'active', 'past_due'])
            ->update(['status' => 'expired']);

        $sub = Subscription::create($data);
        AuditLogger::log('subscription.created', $sub, null, $data, $data['company_id']);

        return response()->json($sub->load('plan', 'company:id,name'), 201);
    }

    public function update(Request $request, Subscription $subscription)
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(['trial', 'active', 'past_due', 'cancelled', 'expired'])],
            'ends_at' => ['sometimes', 'nullable', 'date'],
            'mark_paid' => ['sometimes', 'boolean'],
            'payment_reference' => ['sometimes', 'nullable', 'string', 'max:120'],
        ]);
        if (! empty($data['mark_paid'])) {
            $data['paid_at'] = now();
            $data['status'] = 'active';
        }
        unset($data['mark_paid']);
        $subscription->fill($data);
        AuditLogger::changes('subscription.updated', $subscription);
        $subscription->save();

        return response()->json($subscription->load('plan', 'company:id,name'));
    }
}
