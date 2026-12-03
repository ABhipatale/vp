<?php

namespace App\Providers;

use App\Support\TenantContext;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(TenantContext::class);
    }

    public function boot(): void
    {

        RateLimiter::for('api', fn (Request $r) => Limit::perMinute(120)->by($r->user()?->id ?: $r->ip()));
        // Strict in production; relaxed locally so automated UI checks don't lock themselves out.
        $prod = $this->app->isProduction();
        RateLimiter::for('login', fn (Request $r) => [
            Limit::perMinute($prod ? 10 : 120)->by($r->ip()),
            Limit::perMinute($prod ? 5 : 60)->by(strtolower((string) $r->input('email')).'|'.$r->ip()),
        ]);
        RateLimiter::for('punch', fn (Request $r) => Limit::perMinute(6)->by($r->user()?->id ?: $r->ip()));
        RateLimiter::for('geocode', fn (Request $r) => Limit::perMinute(30)->by($r->user()?->id ?: $r->ip()));
        RateLimiter::for('ping', fn (Request $r) => Limit::perMinute(4)->by($r->user()?->id ?: $r->ip()));
    }
}
