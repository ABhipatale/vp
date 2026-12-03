<?php

namespace Database\Seeders;

use App\Models\Plan;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

/** Required reference data: roles, plans and the platform super admin. */
class CoreSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([Role::SUPER_ADMIN => 'Super Admin', Role::COMPANY_ADMIN => 'Company Admin', Role::EMPLOYEE => 'Employee'] as $slug => $name) {
            Role::updateOrCreate(['slug' => $slug], ['name' => $name]);
        }

        $plans = [
            ['slug' => 'starter', 'name' => 'Starter', 'price_monthly' => 999, 'price_yearly' => 9990, 'max_employees' => 25, 'max_sites' => 3,
                'features' => ['GPS attendance', 'Geofencing', 'Payroll', 'Basic reports']],
            ['slug' => 'growth', 'name' => 'Growth', 'price_monthly' => 2999, 'price_yearly' => 29990, 'max_employees' => 150, 'max_sites' => 20,
                'features' => ['Everything in Starter', 'Site P&L', 'Advances', 'Excel/PDF exports', 'Live tracking']],
            ['slug' => 'enterprise', 'name' => 'Enterprise', 'price_monthly' => 7999, 'price_yearly' => 79990, 'max_employees' => null, 'max_sites' => null,
                'features' => ['Everything in Growth', 'Unlimited employees & sites', 'Priority support', 'Audit logs']],
        ];
        foreach ($plans as $p) {
            Plan::updateOrCreate(['slug' => $p['slug']], $p);
        }

        User::firstOrCreate(['email' => env('SUPER_ADMIN_EMAIL', 'superadmin@workforce360.test')], [
            'name' => 'Platform Owner',
            'role_id' => Role::idFor(Role::SUPER_ADMIN),
            'password' => env('SUPER_ADMIN_PASSWORD', 'Admin@12345'),
        ]);
    }
}
