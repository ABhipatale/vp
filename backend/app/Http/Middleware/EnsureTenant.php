<?php

namespace App\Http\Middleware;

use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Binds the request to the authenticated user's company and blocks
 * access for inactive users or suspended/inactive companies.
 */
class EnsureTenant
{
    public function __construct(private readonly TenantContext $tenant) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || ! $user->is_active) {
            return response()->json(['message' => __('Your account is disabled.')], 403);
        }

        if ($user->isSuperAdmin()) {
            return $next($request); // platform scope: no tenant filter
        }

        $company = $user->company;
        if (! $company) {
            return response()->json(['message' => __('No company is linked to this account.')], 403);
        }
        if (! $company->isActive()) {
            return response()->json(['message' => __('Your company account is :status. Please contact support.', ['status' => __($company->status)]), 'code' => 'company_'.$company->status], 403);
        }

        $this->tenant->set($company->id);
        $request->attributes->set('company', $company);

        return $next($request);
    }
}
