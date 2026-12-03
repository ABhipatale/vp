<?php

namespace App\Support;

/**
 * Holds the company (tenant) the current request is scoped to.
 * Set by the EnsureTenant middleware; read by the BelongsToCompany global scope.
 */
class TenantContext
{
    protected ?int $companyId = null;

    public function set(?int $companyId): void
    {
        $this->companyId = $companyId;
    }

    public function id(): ?int
    {
        return $this->companyId;
    }

    public function has(): bool
    {
        return $this->companyId !== null;
    }

    /** Run a callback without tenant scoping (used by system jobs). */
    public function withoutTenant(callable $callback): mixed
    {
        $previous = $this->companyId;
        $this->companyId = null;
        try {
            return $callback();
        } finally {
            $this->companyId = $previous;
        }
    }

    /** Run a callback as a specific tenant (used by scheduled commands). */
    public function runAs(int $companyId, callable $callback): mixed
    {
        $previous = $this->companyId;
        $this->companyId = $companyId;
        try {
            return $callback();
        } finally {
            $this->companyId = $previous;
        }
    }
}
