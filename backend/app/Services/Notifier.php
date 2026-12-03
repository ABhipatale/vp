<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\Role;
use App\Models\User;

class Notifier
{
    public static function user(int $userId, string $type, string $title, ?string $body = null, array $data = [], ?int $companyId = null): void
    {
        AppNotification::create([
            'company_id' => $companyId,
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => $data ?: null,
        ]);
    }

    /** Notify every active admin of a company. */
    public static function companyAdmins(int $companyId, string $type, string $title, ?string $body = null, array $data = []): void
    {
        $adminIds = User::where('company_id', $companyId)
            ->where('role_id', Role::idFor(Role::COMPANY_ADMIN))
            ->where('is_active', true)
            ->pluck('id');

        foreach ($adminIds as $id) {
            self::user($id, $type, $title, $body, $data, $companyId);
        }
    }
}
