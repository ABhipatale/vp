<?php

namespace App\Console\Commands;

use App\Models\Subscription;
use Illuminate\Console\Command;

class ExpireSubscriptions extends Command
{
    protected $signature = 'subscriptions:expire';

    protected $description = 'Mark subscriptions past their end date as past_due/expired';

    public function handle(): int
    {
        $pastDue = Subscription::where('status', 'active')->whereDate('ends_at', '<', now())->update(['status' => 'past_due']);
        $expired = Subscription::where('status', 'trial')->whereDate('ends_at', '<', now())->update(['status' => 'expired']);
        $this->info("past_due: $pastDue, expired trials: $expired");

        return self::SUCCESS;
    }
}
