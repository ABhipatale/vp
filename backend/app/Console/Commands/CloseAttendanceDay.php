<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Services\AttendanceService;
use App\Support\TenantContext;
use Carbon\Carbon;
use Illuminate\Console\Command;

/**
 * Runs hourly. For each company, once it is past midnight local time:
 *  - auto-closes sessions without a punch-out (flagged for review)
 *  - creates absent / leave / holiday rows for the previous day.
 */
class CloseAttendanceDay extends Command
{
    protected $signature = 'attendance:close-day {--date= : Local date to finalize (default: yesterday per company timezone)}';

    protected $description = 'Auto-close open attendance sessions and mark absences';

    public function handle(TenantContext $tenant): int
    {
        Company::where('status', 'active')->each(function (Company $company) use ($tenant) {
            $tenant->runAs($company->id, function () use ($company) {
                $service = AttendanceService::for($company);
                $date = $this->option('date') ?: Carbon::now($company->timezone)->subDay()->toDateString();
                $closed = $service->autoCloseOpenSessions();
                $marked = $service->finalizeDay($date);
                $this->line("{$company->name}: closed {$closed}, marked {$marked} for {$date}");
            });
        });

        return self::SUCCESS;
    }
}
