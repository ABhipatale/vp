<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Plan;
use App\Models\Role;
use App\Models\SalaryStructure;
use App\Models\Shift;
use App\Models\Site;
use App\Models\SiteAssignment;
use App\Models\SiteExpense;
use App\Models\ClientPayment;
use App\Models\Subscription;
use App\Models\User;
use App\Services\PayrollService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Database\Seeders\CoreSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class WorkforceTest extends TestCase
{
    use RefreshDatabase;

    private const SITE_LAT = 18.5913;
    private const SITE_LNG = 73.7389;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CoreSeeder::class);
    }

    /** Build a company with admin, site, and one employee with login. */
    private function makeCompany(string $name, array $settings = []): array
    {
        $company = Company::create(['name' => $name, 'slug' => str()->slug($name), 'status' => 'active', 'timezone' => 'Asia/Kolkata', 'settings' => array_merge(Company::DEFAULT_SETTINGS, $settings)]);
        Subscription::create(['company_id' => $company->id, 'plan_id' => Plan::where('slug', 'growth')->value('id'), 'status' => 'active', 'starts_at' => now(), 'amount' => 0]);

        return app(TenantContext::class)->runAs($company->id, function () use ($company, $name) {
            $admin = User::create(['company_id' => $company->id, 'role_id' => Role::idFor(Role::COMPANY_ADMIN), 'name' => "$name Admin", 'email' => str()->slug($name).'@admin.test', 'password' => 'Secret123']);
            Shift::create(['name' => 'General', 'start_time' => '09:00', 'end_time' => '18:00', 'grace_minutes' => 15, 'half_day_minutes' => 240, 'full_day_minutes' => 480, 'overtime_after_minutes' => 540, 'is_default' => true]);
            $site = Site::create(['name' => "$name Site", 'latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG, 'geofence_radius_m' => 200, 'status' => 'active', 'contract_value' => 100000]);
            $userE = User::create(['company_id' => $company->id, 'role_id' => Role::idFor(Role::EMPLOYEE), 'name' => 'Worker', 'email' => str()->slug($name).'@emp.test', 'password' => 'Secret123']);
            $employee = Employee::create(['employee_code' => 'E1', 'name' => 'Worker', 'status' => 'active', 'user_id' => $userE->id]);
            SalaryStructure::create(['employee_id' => $employee->id, 'wage_type' => 'daily', 'daily_rate' => 800, 'effective_from' => now()->subYear(), 'is_current' => true]);
            SiteAssignment::create(['site_id' => $site->id, 'employee_id' => $employee->id, 'assigned_from' => now()->subYear(), 'is_active' => true]);

            $admin = $admin->fresh();
            $userE = $userE->fresh();

            return compact('company', 'admin', 'site', 'employee', 'userE');
        });
    }

    private function resetTenant(): void
    {
        app(TenantContext::class)->set(null);
    }

    public function test_company_admin_cannot_access_another_companys_records(): void
    {
        $a = $this->makeCompany('Alpha');
        $b = $this->makeCompany('Beta');
        $this->resetTenant();

        Sanctum::actingAs($b['admin']);
        $this->getJson('/api/v1/company/employees/'.$a['employee']->id)->assertNotFound();
        $this->getJson('/api/v1/company/sites/'.$a['site']->id)->assertNotFound();
        $this->putJson('/api/v1/company/sites/'.$a['site']->id, ['name' => 'Hacked', 'geofence_radius_m' => 100, 'status' => 'active'])->assertNotFound();

        $list = $this->getJson('/api/v1/company/employees')->assertOk()->json('data');
        $this->assertCount(1, $list);
        $this->assertEquals($b['employee']->id, $list[0]['id']);

        // Cannot assign another company's site to own employee
        $this->postJson('/api/v1/company/employees/'.$b['employee']->id.'/assign', ['site_id' => $a['site']->id])->assertUnprocessable();
    }

    public function test_tenant_id_cannot_be_spoofed_on_create(): void
    {
        $a = $this->makeCompany('Alpha');
        $b = $this->makeCompany('Beta');
        $this->resetTenant();

        Sanctum::actingAs($b['admin']);
        $this->postJson('/api/v1/company/sites', ['name' => 'Sneaky', 'company_id' => $a['company']->id, 'geofence_radius_m' => 100, 'status' => 'active'])->assertCreated();
        $this->assertDatabaseHas('sites', ['name' => 'Sneaky', 'company_id' => $b['company']->id]);
    }

    public function test_role_boundaries(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();

        Sanctum::actingAs($a['userE']);
        $this->getJson('/api/v1/company/dashboard')->assertForbidden();
        $this->getJson('/api/v1/platform/dashboard')->assertForbidden();

        Sanctum::actingAs($a['admin']);
        $this->getJson('/api/v1/platform/companies')->assertForbidden();
        $this->getJson('/api/v1/me/dashboard')->assertForbidden();
    }

    public function test_suspended_company_is_locked_out(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        $a['company']->update(['status' => 'suspended']);

        $this->postJson('/api/v1/auth/login', ['email' => $a['admin']->email, 'password' => 'Secret123'])->assertUnprocessable();
        Sanctum::actingAs($a['admin']);
        $this->getJson('/api/v1/company/dashboard')->assertForbidden();
    }

    public function test_punch_in_and_out_inside_geofence_uses_server_time(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        Carbon::setTestNow(Carbon::parse('2026-11-30 09:05', 'Asia/Kolkata'));
        Sanctum::actingAs($a['userE']);

        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT + 0.0005, 'longitude' => self::SITE_LNG, 'accuracy' => 10])
            ->assertOk()->assertJsonPath('attendance.approval_status', 'approved')->assertJsonPath('attendance.status', 'present');

        // Duplicate punch-in is rejected
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG])->assertUnprocessable();

        Carbon::setTestNow(Carbon::parse('2026-11-30 19:35', 'Asia/Kolkata'));
        $res = $this->postJson('/api/v1/me/punch-out', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG, 'accuracy' => 8])->assertOk();

        $att = Attendance::withoutGlobalScopes()->first();
        $this->assertSame(630, $att->worked_minutes);        // 09:05 → 19:35
        $this->assertSame(0, $att->overtime_minutes);        // overtime is NOT automatic any more
        $this->assertSame('present', $att->status);
        $this->assertEquals(1.0, $att->day_fraction);
        $this->assertEquals(800.0, $att->labour_cost);       // day wage only
        $this->assertEquals(0.0, $att->overtime_amount);

        // Admin adds 1.5 h overtime for the day: suggested pay = 1.5 × (800/8 × 1.5) = 225
        $this->resetTenant();
        Sanctum::actingAs($a['admin']);
        $this->postJson('/api/v1/company/attendance/adjust', ['employee_id' => $a['employee']->id, 'date' => '2026-11-30', 'overtime_hours' => 1.5])->assertOk();
        $att->refresh();
        $this->assertEquals(225.0, $att->overtime_amount);
        $this->assertEquals(1025.0, $att->labour_cost);
        $this->assertDatabaseCount('attendance_locations', 2);
        $this->assertDatabaseHas('audit_logs', ['action' => 'attendance.punch_in']);
        Carbon::setTestNow();
    }

    public function test_late_and_half_day_rules(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        Carbon::setTestNow(Carbon::parse('2026-11-30 09:40', 'Asia/Kolkata'));
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG])->assertJsonPath('attendance.status', 'late');
        Carbon::setTestNow(Carbon::parse('2026-11-30 15:10', 'Asia/Kolkata'));
        $this->postJson('/api/v1/me/punch-out', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG])->assertOk();
        $att = Attendance::withoutGlobalScopes()->first();
        $this->assertSame('half_day', $att->status);
        $this->assertSame(40, $att->late_minutes);
        $this->assertEquals(400.0, $att->labour_cost);
        Carbon::setTestNow();
    }

    public function test_outside_geofence_flag_mode_requires_approval(): void
    {
        $a = $this->makeCompany('Alpha', ['geofence_mode' => 'flag', 'punch_requires_approval' => true]);
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT + 0.02, 'longitude' => self::SITE_LNG])
            ->assertOk()->assertJsonPath('attendance.approval_status', 'pending')->assertJsonPath('attendance.punch_in_within_fence', false);
        $this->assertDatabaseHas('notifications', ['type' => 'attendance.outside_geofence', 'user_id' => $a['admin']->id]);
    }

    public function test_outside_geofence_strict_mode_is_rejected(): void
    {
        $a = $this->makeCompany('Alpha', ['geofence_mode' => 'strict']);
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT + 0.02, 'longitude' => self::SITE_LNG])
            ->assertUnprocessable()->assertJsonValidationErrors('location');
        $this->assertDatabaseCount('attendance', 0);
    }

    public function test_poor_gps_accuracy_is_rejected_in_strict_mode(): void
    {
        $a = $this->makeCompany('Alpha', ['max_gps_accuracy_m' => 100, 'geofence_mode' => 'strict']);
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG, 'accuracy' => 900])
            ->assertUnprocessable()->assertJsonValidationErrors('accuracy');
    }

    public function test_poor_gps_accuracy_is_sent_for_approval_in_flag_mode(): void
    {
        $a = $this->makeCompany('Alpha', ['max_gps_accuracy_m' => 100, 'geofence_mode' => 'flag', 'punch_requires_approval' => true]);
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT, 'longitude' => self::SITE_LNG, 'accuracy' => 301])
            ->assertOk()->assertJsonPath('review_reason', 'accuracy')->assertJsonPath('attendance.approval_status', 'pending');
        $this->assertDatabaseHas('notifications', ['type' => 'attendance.low_accuracy', 'user_id' => $a['admin']->id]);
    }

    public function test_payroll_deducts_advances_once_and_pl_excludes_them(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        $tenant = app(TenantContext::class);

        $tenant->runAs($a['company']->id, function () use ($a) {
            Carbon::setTestNow(Carbon::parse('2026-12-05 12:00', 'Asia/Kolkata'));
            foreach (['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'] as $d) {
                Attendance::create(['employee_id' => $a['employee']->id, 'site_id' => $a['site']->id, 'date' => $d, 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            }
            EmployeeAdvance::create(['employee_id' => $a['employee']->id, 'amount' => 1500, 'given_on' => '2026-11-10', 'payment_method' => 'cash']);
            EmployeeAdvance::create(['employee_id' => $a['employee']->id, 'amount' => 999, 'given_on' => '2026-12-02', 'payment_method' => 'cash']); // next period
            SiteExpense::create(['site_id' => $a['site']->id, 'category' => 'material', 'amount' => 1000, 'expense_date' => '2026-11-03']);
            ClientPayment::create(['site_id' => $a['site']->id, 'amount' => 10000, 'received_on' => '2026-11-04', 'payment_type' => 'running_bill', 'payment_method' => 'upi']);

            $service = PayrollService::for($a['company']);
            $p = $service->calculate($a['employee']->fresh(), '2026-11');
            $this->assertEquals(4000, $p->gross_earnings);
            $this->assertEquals(1500, $p->advance_deduction); // December advance not deducted
            $this->assertEquals(2500, $p->net_payable);

            $p = $service->finalize($p, $a['admin']->id);
            $this->assertEquals('recovered', EmployeeAdvance::where('amount', 1500)->first()->status);
            $this->assertEquals('outstanding', EmployeeAdvance::where('amount', 999)->first()->status);

            $service->recordPayment($p, ['amount' => 2500, 'paid_on' => '2026-12-05', 'payment_method' => 'bank_transfer'], $a['admin']->id);
            $this->assertEquals('paid', $p->fresh()->status);

            $pl = \App\Services\SiteFinanceService::summary($a['site'], '2026-11-01', '2026-11-30');
            $this->assertEquals(4000, $pl['labour_cost']);   // labour counted once, from attendance
            $this->assertEquals(5000, $pl['total_cost']);    // + material; advances & salary payments NOT added
            $this->assertEquals(5000, $pl['net_profit']);
            Carbon::setTestNow();
        });
    }

    public function test_super_admin_can_create_company_with_admin(): void
    {
        $super = User::where('email', 'superadmin@workforce360.test')->first();
        Sanctum::actingAs($super);
        $this->postJson('/api/v1/platform/companies', [
            'name' => 'New Co', 'plan_id' => Plan::first()->id, 'admin_name' => 'Owner', 'admin_email' => 'owner@newco.test', 'admin_password' => 'Password123',
        ])->assertCreated();
        $this->assertDatabaseHas('users', ['email' => 'owner@newco.test', 'role_id' => Role::idFor(Role::COMPANY_ADMIN)]);
        $this->postJson('/api/v1/auth/login', ['email' => 'owner@newco.test', 'password' => 'Password123'])->assertOk()->assertJsonPath('user.role', 'company_admin');
    }

    public function test_wages_settle_for_any_date_range_and_block_double_payment(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        Carbon::setTestNow(Carbon::parse('2026-11-20 12:00', 'Asia/Kolkata'));
        app(TenantContext::class)->runAs($a['company']->id, function () use ($a) {
            foreach (['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-16', '2026-11-17'] as $d) {
                Attendance::create(['employee_id' => $a['employee']->id, 'site_id' => $a['site']->id, 'date' => $d, 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            }
        });

        Sanctum::actingAs($a['admin']);
        // Week 1 (Mon 9 – Sun 15): 3 days × 800
        $this->postJson('/api/v1/company/wages/prepare', ['from' => '2026-11-09', 'to' => '2026-11-15', 'employee_ids' => [$a['employee']->id]])
            ->assertOk()->assertJsonCount(1, 'payroll_ids');
        $p = \App\Models\Payroll::withoutGlobalScopes()->first();
        $this->assertEquals(2400, $p->gross_earnings);

        $this->postJson("/api/v1/company/payroll/{$p->id}/settle", ['paid_on' => '2026-11-16', 'payment_method' => 'cash'])->assertOk()->assertJsonPath('status', 'paid');

        // Overlapping range is refused (would pay 9–15 Nov twice)
        $res = $this->postJson('/api/v1/company/wages/prepare', ['from' => '2026-11-12', 'to' => '2026-11-18', 'employee_ids' => [$a['employee']->id]])->assertOk();
        $this->assertCount(0, $res->json('payroll_ids'));
        $this->assertCount(1, $res->json('skipped'));

        // Next range is fine: 16–18 Nov, 2 days
        $this->postJson('/api/v1/company/wages/prepare', ['from' => '2026-11-16', 'to' => '2026-11-18', 'employee_ids' => [$a['employee']->id]])->assertOk()->assertJsonCount(1, 'payroll_ids');
        $this->assertEquals(1600, \App\Models\Payroll::withoutGlobalScopes()->latest('id')->first()->gross_earnings);

        // Register grid and summary
        $this->getJson('/api/v1/company/wages/register?from=2026-11-09&to=2026-11-18')->assertOk()
            ->assertJsonPath('totals.earned', 4000)->assertJsonPath('rows.0.days.2026-11-09.amount', 800);
        $this->getJson('/api/v1/company/wages/summary?from=2026-11-09&to=2026-11-15')->assertOk()->assertJsonPath('rows.0.state', 'paid');
        Carbon::setTestNow();
    }

    public function test_site_cashflow_splits_wage_payments_by_site_worked(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        Carbon::setTestNow(Carbon::parse('2026-11-20 12:00', 'Asia/Kolkata'));
        app(TenantContext::class)->runAs($a['company']->id, function () use ($a) {
            $siteB = Site::create(['name' => 'Second', 'status' => 'active', 'geofence_radius_m' => 200]);
            // 2 days at site A, 1 day at site B (800 each)
            foreach ([['2026-11-09', $a['site']->id], ['2026-11-10', $a['site']->id], ['2026-11-11', $siteB->id]] as [$d, $sid]) {
                Attendance::create(['employee_id' => $a['employee']->id, 'site_id' => $sid, 'date' => $d, 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            }
            ClientPayment::create(['site_id' => $a['site']->id, 'amount' => 10000, 'received_on' => '2026-11-12', 'payment_type' => 'running_bill', 'payment_method' => 'upi']);
            EmployeeAdvance::create(['employee_id' => $a['employee']->id, 'site_id' => $siteB->id, 'amount' => 300, 'given_on' => '2026-11-10', 'payment_method' => 'cash']);
            $service = PayrollService::for($a['company']);
            $p = $service->finalize($service->calculateRange($a['employee']->fresh(), '2026-11-09', '2026-11-15'), $a['admin']->id);
            $service->recordPayment($p, ['amount' => $p->net_payable, 'paid_on' => '2026-11-16', 'payment_method' => 'cash'], $a['admin']->id); // 2400 - 300 = 2100

            $cf = \App\Services\SiteFinanceService::cashflow($a['company']->id, '2026-11-01', '2026-11-30');
            $rows = collect($cf['rows'])->keyBy(fn ($r) => $r['site']['name']);
            $this->assertEquals(1400, $rows['Alpha Site']['wages_paid']);   // 2/3 of 2100
            $this->assertEquals(700, $rows['Second']['wages_paid']);        // 1/3 of 2100
            $this->assertEquals(300, $rows['Second']['advances']);
            $this->assertEquals(8600, $rows['Alpha Site']['net_balance']);  // 10000 - 1400
            $this->assertEquals(2100, $cf['totals']['wages_paid']);         // nothing lost or double counted
        });
        Carbon::setTestNow();
    }

    public function test_direct_punching_approves_outside_site_and_weak_gps(): void
    {
        $a = $this->makeCompany('Alpha', ['max_gps_accuracy_m' => 100]); // default: no approval needed
        $this->resetTenant();
        Sanctum::actingAs($a['userE']);
        $this->postJson('/api/v1/me/punch-in', ['latitude' => self::SITE_LAT + 0.02, 'longitude' => self::SITE_LNG, 'accuracy' => 400])
            ->assertOk()->assertJsonPath('review_reason', null)
            ->assertJsonPath('attendance.approval_status', 'approved')
            ->assertJsonPath('attendance.punch_in_within_fence', false); // still recorded for the admin
        $this->postJson('/api/v1/me/punch-out', ['latitude' => self::SITE_LAT + 0.02, 'longitude' => self::SITE_LNG, 'accuracy' => 400])
            ->assertOk()->assertJsonPath('attendance.approval_status', 'approved');
        $this->assertDatabaseMissing('notifications', ['type' => 'attendance.outside_geofence']);
    }

    public function test_whatsapp_wage_draft_in_three_languages_and_automatic_send(): void
    {
        $a = $this->makeCompany('Alpha', ['whatsapp_mode' => 'api', 'whatsapp_phone_number_id' => '109876543210', 'whatsapp_language' => 'mr']);
        $this->resetTenant();
        Carbon::setTestNow(Carbon::parse('2026-11-20 12:00', 'Asia/Kolkata'));
        app(TenantContext::class)->runAs($a['company']->id, function () use ($a) {
            $a['employee']->update(['phone' => '98765 43210']);
            foreach (['2026-11-09', '2026-11-10', '2026-11-11'] as $d) {
                Attendance::create(['employee_id' => $a['employee']->id, 'site_id' => $a['site']->id, 'date' => $d, 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            }
            EmployeeAdvance::create(['employee_id' => $a['employee']->id, 'amount' => 500, 'given_on' => '2026-11-10', 'payment_method' => 'cash']);
        });
        $a['company']->forceFill(['whatsapp_token' => 'EAAB-secret-token'])->save();

        Sanctum::actingAs($a['admin']);
        $payload = ['from' => '2026-11-09', 'to' => '2026-11-15', 'employee_ids' => [$a['employee']->id]];

        // Draft: company default language is Marathi; phone normalised; nothing saved
        $res = $this->postJson('/api/v1/company/whatsapp/preview', $payload)->assertOk()->json('data.0');
        $this->assertSame('mr', $res['language']);
        $this->assertSame('919876543210', $res['to']);
        $this->assertStringContainsString('हातात मिळणारी रक्कम: ₹1,900', $res['body']);  // 2400 earned − 500 advance
        $this->assertStringContainsString('उचल कपात: −₹500', $res['body']);
        $this->assertStringStartsWith('https://wa.me/919876543210?text=', $res['link']);
        $this->assertDatabaseCount('payrolls', 0);

        foreach (['hi' => 'हाथ में मिलने वाली राशि: ₹1,900', 'en' => 'Amount in hand: ₹1,900'] as $lang => $needle) {
            $this->postJson('/api/v1/company/whatsapp/preview', $payload + ['language' => $lang])->assertOk()
                ->assertJsonPath('data.0.language', $lang);
            $this->assertStringContainsString($needle, $this->postJson('/api/v1/company/whatsapp/preview', $payload + ['language' => $lang])->json('data.0.body'));
        }

        // Automatic send through the (faked) WhatsApp Cloud API
        \Illuminate\Support\Facades\Http::fake(['graph.facebook.com/*' => \Illuminate\Support\Facades\Http::response(['messages' => [['id' => 'wamid.TEST']]], 200)]);
        $this->postJson('/api/v1/company/whatsapp/send', $payload)->assertOk()->assertJsonPath('summary.sent', 1);
        \Illuminate\Support\Facades\Http::assertSent(fn ($r) => str_contains($r->url(), '/109876543210/messages')
            && $r->hasHeader('Authorization', 'Bearer EAAB-secret-token') && $r['to'] === '919876543210' && $r['type'] === 'text');
        $this->assertDatabaseHas('whatsapp_messages', ['status' => 'sent', 'provider_message_id' => 'wamid.TEST', 'mode' => 'api']);

        // The access token is never exposed by the settings API
        $this->assertStringNotContainsString('EAAB-secret-token', $this->getJson('/api/v1/company/settings')->assertOk()->assertJsonPath('whatsapp_token_set', true)->getContent());
        Carbon::setTestNow();
    }

    public function test_admin_can_override_day_wage_add_overtime_adjust_settlement_and_reprice(): void
    {
        $a = $this->makeCompany('Alpha');
        $this->resetTenant();
        Carbon::setTestNow(Carbon::parse('2026-11-20 12:00', 'Asia/Kolkata'));
        $emp = $a['employee'];
        app(TenantContext::class)->runAs($a['company']->id, function () use ($a, $emp) {
            foreach (['2026-11-09', '2026-11-10', '2026-11-11'] as $d) {
                Attendance::create(['employee_id' => $emp->id, 'site_id' => $a['site']->id, 'date' => $d, 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            }
        });
        Sanctum::actingAs($a['admin']);

        // Per-day control: custom wage for one day + explicit overtime amount on another
        $this->postJson('/api/v1/company/attendance/adjust', ['employee_id' => $emp->id, 'date' => '2026-11-09', 'wage_override' => 1000, 'wage_note' => 'Night work'])->assertOk();
        $this->postJson('/api/v1/company/attendance/adjust', ['employee_id' => $emp->id, 'date' => '2026-11-10', 'overtime_hours' => 2, 'overtime_amount' => 300])->assertOk();
        // A day with no record can be created from the register
        $this->postJson('/api/v1/company/attendance/adjust', ['employee_id' => $emp->id, 'date' => '2026-11-12', 'status' => 'half_day'])->assertCreated();
        $this->assertEquals(400.0, Attendance::withoutGlobalScopes()->whereDate('date', '2026-11-12')->value('labour_cost'));

        // Settlement 9–12 Nov: 1000 (override) + 800+300 (OT) + 800 + 400 = 3300; OT line = 300 for 2 h
        $this->postJson('/api/v1/company/wages/prepare', ['from' => '2026-11-09', 'to' => '2026-11-12', 'employee_ids' => [$emp->id]])->assertOk();
        $p = \App\Models\Payroll::withoutGlobalScopes()->first();
        $this->assertEquals(3300, $p->gross_earnings);
        $this->assertEquals(300, $p->overtime_amount);
        $this->assertEquals(120, $p->overtime_minutes);

        // After calculating: bonus +200 and deduction −100 on the draft
        $res = $this->putJson("/api/v1/company/payroll/{$p->id}", ['adjustments' => [['label' => 'Diwali bonus', 'amount' => 200], ['label' => 'Tool damage', 'amount' => -100]]])->assertOk();
        $this->assertEquals(3500, $res->json('gross_earnings'));
        $this->assertEquals(100, $res->json('other_deductions'));
        $this->assertEquals(3400, $res->json('net_payable'));
        // adjustments survive recalculation
        $this->postJson('/api/v1/company/wages/prepare', ['from' => '2026-11-09', 'to' => '2026-11-12', 'employee_ids' => [$emp->id]])->assertOk();
        $this->assertEquals(3400, $p->fresh()->net_payable);

        // Finalized days are locked
        $this->postJson("/api/v1/company/payroll/{$p->id}/finalize")->assertOk();
        $this->postJson('/api/v1/company/attendance/adjust', ['employee_id' => $emp->id, 'date' => '2026-11-10', 'wage_override' => 5])->assertUnprocessable();

        // New day after the settlement, then a rate change recalculated from that day (override days stay)
        app(TenantContext::class)->runAs($a['company']->id, function () use ($a, $emp) {
            Attendance::create(['employee_id' => $emp->id, 'site_id' => $a['site']->id, 'date' => '2026-11-16', 'status' => 'present', 'day_fraction' => 1, 'labour_cost' => 800, 'approval_status' => 'approved']);
            Attendance::create(['employee_id' => $emp->id, 'site_id' => $a['site']->id, 'date' => '2026-11-17', 'status' => 'present', 'day_fraction' => 1, 'wage_override' => 900, 'labour_cost' => 900, 'approval_status' => 'approved']);
        });
        $res = $this->postJson("/api/v1/company/employees/{$emp->id}/salary", ['wage_type' => 'daily', 'daily_rate' => 1000, 'effective_from' => '2026-11-16', 'recalculate_from' => '2026-11-16'])->assertOk();
        $this->assertSame(1, $res->json('recalculation.days_updated'));
        $this->assertEquals(1000.0, Attendance::withoutGlobalScopes()->whereDate('date', '2026-11-16')->value('labour_cost'));
        $this->assertEquals(900.0, Attendance::withoutGlobalScopes()->whereDate('date', '2026-11-17')->value('labour_cost')); // override kept
        $this->assertEquals(1000.0, Attendance::withoutGlobalScopes()->whereDate('date', '2026-11-09')->value('labour_cost')); // settled day untouched (still its override)
        Carbon::setTestNow();
    }
}
