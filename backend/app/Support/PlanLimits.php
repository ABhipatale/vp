<?php

namespace App\Support;

use App\Models\Company;
use App\Models\Employee;
use App\Models\Site;
use Illuminate\Validation\ValidationException;

class PlanLimits
{
    public static function ensureCanAdd(Company $company, string $resource): void
    {
        $plan = $company->currentSubscription?->plan;
        if (! $plan) {
            return;
        }
        [$limit, $count, $label] = match ($resource) {
            'employees' => [$plan->max_employees, Employee::where('company_id', $company->id)->where('status', 'active')->count(), __('active employees')],
            'sites' => [$plan->max_sites, Site::where('company_id', $company->id)->count(), __('sites')],
        };
        if ($limit !== null && $count >= $limit) {
            throw ValidationException::withMessages([
                'plan' => __('Your :plan plan allows up to :limit :label. Upgrade your plan to add more.', ['plan' => $plan->name, 'limit' => $limit, 'label' => $label]),
            ]);
        }
    }
}
