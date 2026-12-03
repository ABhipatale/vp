<?php

namespace App\Models\Concerns;

use App\Models\Company;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Enforces company_id-based tenant isolation.
 * Every query is constrained to the current tenant, and new records are
 * stamped with it, so a company can never read or write another company's data.
 */
trait BelongsToCompany
{
    public static function bootBelongsToCompany(): void
    {
        static::addGlobalScope('company', function (Builder $builder) {
            $tenant = app(TenantContext::class);
            if ($tenant->has()) {
                $builder->where($builder->getModel()->getTable().'.company_id', $tenant->id());
            }
        });

        static::creating(function ($model) {
            $tenant = app(TenantContext::class);
            if ($tenant->has()) {
                // Never allow a tenant user to write into another company.
                $model->company_id = $tenant->id();
            }
        });
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
