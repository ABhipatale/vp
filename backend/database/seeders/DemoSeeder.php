<?php

namespace Database\Seeders;

use App\Models\Attendance;
use App\Models\AttendanceLocation;
use App\Models\ClientPayment;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\Plan;
use App\Models\Project;
use App\Models\Role;
use App\Models\SalaryStructure;
use App\Models\Shift;
use App\Models\Site;
use App\Models\SiteAssignment;
use App\Models\SiteExpense;
use App\Models\Subscription;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\PayrollService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class DemoSeeder extends Seeder
{
    private array $firstNames = ['Rahul', 'Amit', 'Suresh', 'Vikram', 'Sanjay', 'Ravi', 'Anil', 'Prakash', 'Mahesh', 'Ganesh', 'Rajesh', 'Deepak', 'Sunil', 'Manoj', 'Ajay', 'Nitin', 'Santosh', 'Vijay', 'Kiran', 'Ashok', 'Priya', 'Sneha', 'Pooja', 'Kavita'];
    private array $lastNames = ['Patil', 'Jadhav', 'Shinde', 'Pawar', 'Kale', 'More', 'Deshmukh', 'Kulkarni', 'Gaikwad', 'Chavan', 'Joshi', 'Sawant'];

    public function run(): void
    {
        mt_srand(360);
        $tenant = app(TenantContext::class);

        $this->company($tenant, [
            'name' => 'Abnexa Constructions Pvt Ltd', 'email' => 'admin@abnexa.test', 'plan' => 'growth',
            'admin' => ['Abhijeet Patale', 'admin@abnexa.test'], 'employees' => 18,
            'sites' => [
                ['Hinjewadi Tech Park Tower B', 18.5913, 73.7389, 'Infosys Realty', 4800000, 'active'],
                ['Baner Residency Phase 2', 18.5590, 73.7868, 'Kumar Builders', 3200000, 'active'],
                ['Kharadi Mall Renovation', 18.5515, 73.9348, 'Phoenix Retail', 2100000, 'active'],
                ['Wakad Villa Project', 18.5987, 73.7650, 'Mr. S. Kulkarni', 950000, 'on_hold'],
            ],
        ], true);

        $this->company($tenant, [
            'name' => 'Skyline Facility Services', 'email' => 'admin@skyline.test', 'plan' => 'starter',
            'admin' => ['Neha Sharma', 'admin@skyline.test'], 'employees' => 8,
            'sites' => [
                ['Magarpatta Office Cleaning', 18.5158, 73.9272, 'Magarpatta City', 600000, 'active'],
                ['Viman Nagar Security', 18.5679, 73.9143, 'Symbiosis Society', 420000, 'active'],
            ],
        ], false);

        // A suspended tenant to demonstrate platform controls
        $c = Company::create(['name' => 'Metro Infra Works', 'slug' => 'metro-infra-works', 'email' => 'ops@metroinfra.test', 'status' => 'suspended', 'settings' => Company::DEFAULT_SETTINGS]);
        Subscription::create(['company_id' => $c->id, 'plan_id' => Plan::where('slug', 'starter')->value('id'), 'status' => 'past_due', 'billing_cycle' => 'monthly', 'amount' => 999, 'starts_at' => now()->subMonthsNoOverflow(2), 'ends_at' => now()->subMonth()]);
        User::create(['company_id' => $c->id, 'role_id' => Role::idFor(Role::COMPANY_ADMIN), 'name' => 'Metro Admin', 'email' => 'admin@metroinfra.test', 'password' => 'Admin@12345']);
    }

    private function company(TenantContext $tenant, array $cfg, bool $primary): void
    {
        $company = Company::create([
            'name' => $cfg['name'], 'slug' => \Illuminate\Support\Str::slug($cfg['name']), 'email' => $cfg['email'],
            'phone' => '+91 98'.mt_rand(10000000, 99999999), 'address' => 'Pune, Maharashtra', 'status' => 'active',
            'timezone' => 'Asia/Kolkata', 'currency' => 'INR',
            'settings' => array_merge(Company::DEFAULT_SETTINGS, ['location_tracking_enabled' => $primary]),
            'created_at' => now()->subMonthsNoOverflow($primary ? 8 : 4),
        ]);
        $plan = Plan::where('slug', $cfg['plan'])->first();
        foreach (range($primary ? 7 : 3, 0) as $m) {
            Subscription::create([
                'company_id' => $company->id, 'plan_id' => $plan->id, 'status' => $m === 0 ? 'active' : 'expired', 'billing_cycle' => 'monthly',
                'amount' => $plan->price_monthly, 'starts_at' => now()->subMonthsNoOverflow($m)->startOfMonth(), 'ends_at' => now()->subMonthsNoOverflow($m)->endOfMonth(),
                'paid_at' => now()->subMonthsNoOverflow($m)->startOfMonth()->addDays(2), 'payment_reference' => 'INV-'.mt_rand(100000, 999999),
            ]);
        }

        $tenant->runAs($company->id, function () use ($company, $cfg, $primary) {
            User::create(['company_id' => $company->id, 'role_id' => Role::idFor(Role::COMPANY_ADMIN), 'name' => $cfg['admin'][0], 'email' => $cfg['admin'][1], 'password' => 'Admin@12345']);

            $shift = Shift::create(['name' => 'General', 'start_time' => '09:00', 'end_time' => '18:00', 'grace_minutes' => 15, 'half_day_minutes' => 240, 'full_day_minutes' => 480, 'overtime_after_minutes' => 540, 'is_default' => true]);
            Shift::create(['name' => 'Early', 'start_time' => '07:00', 'end_time' => '15:00', 'grace_minutes' => 10, 'half_day_minutes' => 240, 'full_day_minutes' => 450, 'overtime_after_minutes' => 480]);

            $project = Project::create(['name' => $primary ? 'Pune Commercial Portfolio FY26' : 'Facility Contracts 2026', 'client_name' => 'Multiple', 'contract_value' => 0, 'status' => 'active']);

            $start = Carbon::now($company->timezone)->subDays(75)->startOfDay();
            $sites = collect($cfg['sites'])->map(fn ($s, $i) => Site::create([
                'project_id' => $project->id, 'name' => $s[0], 'code' => 'S-'.str_pad($i + 1, 3, '0', STR_PAD_LEFT),
                'address' => $s[0].', Pune', 'latitude' => $s[1], 'longitude' => $s[2], 'geofence_radius_m' => 250,
                'client_name' => $s[3], 'client_phone' => '+91 90'.mt_rand(10000000, 99999999), 'client_email' => 'accounts@'.\Illuminate\Support\Str::slug($s[3]).'.test',
                'budget' => round($s[4] * 0.78), 'contract_value' => $s[4], 'start_date' => $start->toDateString(),
                'end_date' => now()->addMonths(mt_rand(3, 9))->toDateString(), 'status' => $s[5],
            ]));
            $project->update(['contract_value' => $sites->sum('contract_value')]);

            Holiday::create(['date' => now()->subDays(40)->toDateString(), 'name' => 'Regional Holiday', 'is_paid' => true]);
            Holiday::create(['date' => now()->addDays(20)->toDateString(), 'name' => 'Festival Holiday', 'is_paid' => true]);

            $designations = $primary ? ['Mason', 'Carpenter', 'Electrician', 'Plumber', 'Helper', 'Site Supervisor', 'Welder', 'Painter'] : ['Housekeeping', 'Security Guard', 'Supervisor'];
            $employees = collect();
            for ($i = 1; $i <= $cfg['employees']; $i++) {
                $name = $this->firstNames[array_rand($this->firstNames)].' '.$this->lastNames[array_rand($this->lastNames)];
                $designation = $designations[($i - 1) % count($designations)];
                $e = Employee::create([
                    'employee_code' => ($primary ? 'ABX' : 'SKY').str_pad($i, 3, '0', STR_PAD_LEFT), 'name' => $name,
                    'phone' => '+91 9'.mt_rand(100000000, 999999999), 'designation' => $designation,
                    'department' => str_contains($designation, 'Supervisor') ? 'Management' : 'Operations',
                    'joining_date' => $start->copy()->subDays(mt_rand(10, 400))->toDateString(), 'status' => 'active',
                    'shift_id' => $shift->id, 'location_consent_at' => now()->subDays(60), 'address' => 'Pune',
                ]);
                $monthly = str_contains($designation, 'Supervisor');
                SalaryStructure::create([
                    'employee_id' => $e->id, 'wage_type' => $monthly ? 'monthly' : 'daily',
                    'daily_rate' => $monthly ? 0 : [650, 700, 750, 800, 900, 1000][mt_rand(0, 5)],
                    'monthly_salary' => $monthly ? 32000 : 0, 'overtime_rate_per_hour' => 0,
                    'paid_leaves_per_month' => $monthly ? 2 : 0, 'effective_from' => $start->toDateString(), 'is_current' => true,
                ]);
                SiteAssignment::create(['site_id' => $sites[($i - 1) % $sites->count()]->id, 'employee_id' => $e->id, 'assigned_from' => $start->toDateString(), 'is_active' => true]);
                $employees->push($e->fresh(['salary', 'activeAssignment.site', 'shift']));
            }

            // First employee of each company gets a login (demo)
            $loginEmail = $primary ? 'employee@abnexa.test' : 'employee@skyline.test';
            $u = User::create(['company_id' => $company->id, 'role_id' => Role::idFor(Role::EMPLOYEE), 'name' => $employees[0]->name, 'email' => $loginEmail, 'password' => 'Employee@123']);
            $employees[0]->update(['user_id' => $u->id]);
            $employees[0]->setRelation('user', $u);

            $this->attendanceHistory($company, $employees, $start);
            $this->finance($company, $sites, $employees, $start, $primary);
        });
    }

    private function attendanceHistory(Company $company, $employees, Carbon $start): void
    {
        $service = AttendanceService::for($company);
        $tz = $company->timezone;
        $today = Carbon::now($tz)->startOfDay();
        $holidays = Holiday::pluck('date')->map(fn ($d) => $d->format('Y-m-d'))->all();

        foreach ($employees as $idx => $e) {
            $site = $e->activeAssignment->site;
            $reliability = mt_rand(80, 98);
            for ($d = $start->copy(); $d->toDateString() <= $today->toDateString(); $d->addDay()) {
                $date = $d->toDateString();
                $isToday = $d->isSameDay($today);
                if ($d->dayOfWeek === 0) {
                    continue;
                }
                if (in_array($date, $holidays)) {
                    Attendance::create(['employee_id' => $e->id, 'site_id' => $site->id, 'date' => $date, 'status' => 'holiday', 'source' => 'system']);
                    continue;
                }
                $roll = mt_rand(1, 100);
                if (! $isToday && $roll > $reliability) {
                    Attendance::create(['employee_id' => $e->id, 'site_id' => $site->id, 'date' => $date, 'status' => $roll > 97 ? 'on_leave' : 'absent', 'source' => 'system']);
                    continue;
                }
                if ($isToday && ($roll > 85 || $site->status !== 'active')) {
                    continue; // not yet punched in today
                }

                $inMin = mt_rand(-20, 10) + (mt_rand(1, 100) > 82 ? mt_rand(16, 55) : 0);
                $in = Carbon::parse("$date 09:00", $tz)->addMinutes($inMin);
                $workMin = mt_rand(1, 100) > 92 ? mt_rand(250, 420) : mt_rand(480, 640);
                $out = $in->copy()->addMinutes($workMin);
                $offFence = mt_rand(1, 100) > 93;
                [$lat, $lng] = $this->jitter($site->latitude, $site->longitude, $offFence ? 600 : 120);

                $a = new Attendance([
                    'employee_id' => $e->id, 'site_id' => $site->id, 'shift_id' => $e->shift_id, 'date' => $date,
                    'punch_in_at' => $in->copy()->utc(), 'punch_in_lat' => $lat, 'punch_in_lng' => $lng,
                    'status' => 'present', 'source' => 'app',
                    'approval_status' => $offFence ? ($isToday || $d->diffInDays($today) < 4 ? 'pending' : 'approved') : 'approved',
                ]);
                $a->punch_in_distance_m = \App\Services\Geo::distance($lat, $lng, $site->latitude, $site->longitude);
                $a->punch_in_within_fence = $a->punch_in_distance_m <= $site->geofence_radius_m;
                $a->setRelation('employee', $e);

                $stillWorking = $isToday && $out->greaterThan(Carbon::now($tz));
                if ($isToday && $in->greaterThan(Carbon::now($tz))) {
                    continue;
                }
                if (! $stillWorking) {
                    [$olat, $olng] = $this->jitter($site->latitude, $site->longitude, 120);
                    $a->fill(['punch_out_at' => $out->copy()->utc(), 'punch_out_lat' => $olat, 'punch_out_lng' => $olng]);
                    $a->punch_out_distance_m = \App\Services\Geo::distance($olat, $olng, $site->latitude, $site->longitude);
                    $a->punch_out_within_fence = $a->punch_out_distance_m <= $site->geofence_radius_m;
                    $service->evaluate($a);
                } else {
                    $late = $inMin > 15 ? $inMin : 0;
                    $a->fill(['late_minutes' => $late, 'status' => $late ? 'late' : 'present']);
                }
                $a->save();

                AttendanceLocation::create(['attendance_id' => $a->id, 'employee_id' => $e->id, 'type' => 'punch_in', 'latitude' => $lat, 'longitude' => $lng, 'accuracy_m' => mt_rand(5, 40), 'distance_m' => $a->punch_in_distance_m, 'within_fence' => $a->punch_in_within_fence, 'recorded_at' => $a->punch_in_at]);
                if ($a->punch_out_at) {
                    AttendanceLocation::create(['attendance_id' => $a->id, 'employee_id' => $e->id, 'type' => 'punch_out', 'latitude' => $a->punch_out_lat, 'longitude' => $a->punch_out_lng, 'accuracy_m' => mt_rand(5, 40), 'distance_m' => $a->punch_out_distance_m, 'within_fence' => $a->punch_out_within_fence, 'recorded_at' => $a->punch_out_at]);
                }
            }
        }

        // A couple of pending requests for the approvals queue
        $e = $employees[1];
        LeaveRequest::create(['employee_id' => $e->id, 'leave_type' => 'casual', 'from_date' => now()->addDays(3)->toDateString(), 'to_date' => now()->addDays(4)->toDateString(), 'days' => 2, 'reason' => 'Family function in village', 'status' => 'pending']);
        \App\Models\AttendanceCorrection::create(['employee_id' => $employees[2]->id, 'date' => now()->subDays(2)->toDateString(), 'requested_punch_out_at' => Carbon::parse(now()->subDays(2)->toDateString().' 18:30', $tz)->utc(), 'reason' => 'Phone battery died, could not punch out', 'status' => 'pending']);
    }

    private function finance(Company $company, $sites, $employees, Carbon $start, bool $primary): void
    {
        $categories = ['material' => [15000, 180000], 'transportation' => [2000, 18000], 'equipment' => [5000, 60000], 'other' => [1000, 12000]];
        foreach ($sites as $site) {
            for ($d = $start->copy(); $d->lte(now()); $d->addDays(mt_rand(3, 8))) {
                $cat = array_rand($categories);
                SiteExpense::create([
                    'site_id' => $site->id, 'category' => $cat, 'amount' => round(mt_rand(...$categories[$cat]) * ($primary ? 1 : 0.3), -2), 'expense_date' => $d->toDateString(),
                    'vendor' => ['UltraTech Cement', 'Tata Steel Dealer', 'Shree Transport', 'JCB Rentals', 'Local Hardware'][mt_rand(0, 4)],
                    'description' => ucfirst($cat).' for '.$site->name, 'reference' => 'BILL-'.mt_rand(1000, 9999),
                ]);
            }
            ClientPayment::create(['site_id' => $site->id, 'amount' => round($site->contract_value * 0.15, -3), 'received_on' => $start->toDateString(), 'payment_type' => 'advance', 'payment_method' => 'bank_transfer', 'reference' => 'NEFT'.mt_rand(100000, 999999)]);
            for ($d = $start->copy()->addDays(20); $d->lte(now()); $d->addDays(mt_rand(18, 26))) {
                ClientPayment::create(['site_id' => $site->id, 'amount' => round($site->contract_value * mt_rand(10, 18) / 100, -3), 'received_on' => $d->toDateString(), 'payment_type' => 'running_bill', 'payment_method' => 'bank_transfer', 'reference' => 'RA-'.mt_rand(100, 999)]);
            }
        }

        foreach ($employees->random(min(7, $employees->count())) as $e) {
            EmployeeAdvance::create(['employee_id' => $e->id, 'site_id' => $e->activeAssignment->site_id, 'amount' => [2000, 3000, 5000, 8000][mt_rand(0, 3)], 'given_on' => now()->subDays(mt_rand(5, 60))->toDateString(), 'payment_method' => ['cash', 'upi'][mt_rand(0, 1)], 'notes' => 'Personal requirement', 'status' => 'outstanding']);
        }

        // Day-basis wages settled weekly (Mon–Sun): older weeks paid, last week finalized & partly paid,
        // current week still running (unsettled).
        $service = PayrollService::for($company);
        $admin = User::where('company_id', $company->id)->first();
        $tz = $company->timezone;
        $lastSunday = Carbon::now($tz)->startOfWeek()->subDay();
        $weekStart = $start->copy()->startOfWeek();
        while ($weekStart->lessThanOrEqualTo($lastSunday)) {
            $from = $weekStart->copy()->max($start)->toDateString();
            $to = $weekStart->copy()->endOfWeek()->toDateString();
            $isLastWeek = $weekStart->copy()->endOfWeek()->isSameDay($lastSunday);
            foreach ($employees as $e) {
                $p = $service->calculateRange($e->fresh('salary'), $from, $to);
                if ($p->gross_earnings <= 0) {
                    $p->delete();
                    continue;
                }
                $p = $service->finalize($p, $admin->id);
                $pay = $isLastWeek ? (mt_rand(0, 1) ? round($p->net_payable * 0.5, 2) : 0) : $p->net_payable;
                if ($pay > 0) {
                    $service->recordPayment($p, ['amount' => $pay, 'paid_on' => Carbon::parse($to)->addDay()->toDateString(), 'payment_method' => ['cash', 'upi', 'bank_transfer'][mt_rand(0, 2)], 'reference' => 'WK-'.Carbon::parse($from)->format('dmy').'-'.$e->id], $admin->id);
                }
            }
            $weekStart->addWeek();
        }
    }

    private function jitter(float $lat, float $lng, int $meters): array
    {
        $r = $meters / 111320 * sqrt(mt_rand(0, 1000) / 1000);
        $t = mt_rand(0, 628) / 100;

        return [round($lat + $r * cos($t), 7), round($lng + $r * sin($t) / cos(deg2rad($lat)), 7)];
    }
}
