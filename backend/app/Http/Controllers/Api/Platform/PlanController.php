<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class PlanController extends Controller
{
    public function index()
    {
        return response()->json(Plan::withCount(['subscriptions' => fn ($q) => $q->whereIn('status', ['active', 'trial'])])->orderBy('price_monthly')->get());
    }

    public function store(Request $request)
    {
        $plan = Plan::create($this->validated($request) + ['slug' => Str::slug($request->input('name')).'-'.Str::lower(Str::random(4))]);
        AuditLogger::log('plan.created', $plan);

        return response()->json($plan, 201);
    }

    public function update(Request $request, Plan $plan)
    {
        $plan->fill($this->validated($request));
        AuditLogger::changes('plan.updated', $plan);
        $plan->save();

        return response()->json($plan);
    }

    public function destroy(Plan $plan)
    {
        if ($plan->subscriptions()->exists()) {
            $plan->update(['is_active' => false]);

            return response()->json(['message' => __('Plan has subscriptions and was deactivated instead.')]);
        }
        $plan->delete();

        return response()->json(['message' => __('Plan deleted')]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'price_monthly' => ['required', 'numeric', 'min:0'],
            'price_yearly' => ['required', 'numeric', 'min:0'],
            'max_employees' => ['nullable', 'integer', 'min:1'],
            'max_sites' => ['nullable', 'integer', 'min:1'],
            'features' => ['nullable', 'array'],
            'features.*' => ['string', 'max:120'],
            'is_active' => ['boolean'],
        ]);
    }
}
