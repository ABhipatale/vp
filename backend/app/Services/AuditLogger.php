<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Model;

class AuditLogger
{
    private const HIDDEN = ['password', 'remember_token', 'bank_account'];

    public static function log(string $action, ?Model $model = null, ?array $old = null, ?array $new = null, ?int $companyId = null): void
    {
        $request = request();
        $user = $request?->user() ?? ($model instanceof \App\Models\User ? $model : null);

        AuditLog::create([
            'company_id' => $companyId ?? $model?->company_id ?? app(TenantContext::class)->id() ?? $user?->company_id,
            'user_id' => $user?->id,
            'action' => $action,
            'auditable_type' => $model ? class_basename($model) : null,
            'auditable_id' => $model?->getKey(),
            'old_values' => $old ? self::clean($old) : null,
            'new_values' => $new ? self::clean($new) : null,
            'ip_address' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 250),
        ]);
    }

    /** Log a model change using its dirty attributes. Call before save(). */
    public static function changes(string $action, Model $model): void
    {
        $dirty = $model->getDirty();
        if (! $dirty) {
            return;
        }
        $old = array_intersect_key($model->getOriginal(), $dirty);
        self::log($action, $model, $old, $dirty);
    }

    private static function clean(array $values): array
    {
        foreach (self::HIDDEN as $key) {
            if (array_key_exists($key, $values)) {
                $values[$key] = '***';
            }
        }

        return $values;
    }
}
