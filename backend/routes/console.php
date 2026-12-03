<?php

use Illuminate\Support\Facades\Schedule;

// Hostinger cron: * * * * * cd /path/to/backend && php artisan schedule:run >> /dev/null 2>&1
Schedule::command('attendance:close-day')->dailyAt('00:30')->withoutOverlapping();
Schedule::command('subscriptions:expire')->dailyAt('01:00');
Schedule::command('sanctum:prune-expired --hours=24')->daily();
Schedule::command('backup:database')->dailyAt('02:00');
