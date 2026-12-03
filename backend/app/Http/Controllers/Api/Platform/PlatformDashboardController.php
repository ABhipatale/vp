<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Site;
use App\Models\Subscription;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class PlatformDashboardController extends Controller
{
    public function __invoke()
    {
        $now = Carbon::now();
        $monthStart = $now->copy()->startOfMonth();

        $statusCounts = Company::select('status', DB::raw('count(*) as c'))->groupBy('status')->pluck('c', 'status');

        $activeSubs = Subscription::whereIn('status', ['active', 'trial'])
            ->whereIn('id', Subscription::selectRaw('MAX(id)')->groupBy('company_id'))->with('plan')->get();
        $mrr = $activeSubs->where('status', 'active')->sum(fn ($s) => $s->billing_cycle === 'yearly' ? $s->amount / 12 : (float) $s->amount);

        // Revenue collected per month for the last 12 months
        $revenueTrend = Subscription::whereNotNull('paid_at')->where('paid_at', '>=', $now->copy()->subMonthsNoOverflow(11)->startOfMonth())
            ->selectRaw("DATE_FORMAT(paid_at, '%Y-%m') as month, SUM(amount) as total")->groupBy('month')->pluck('total', 'month');
        $companyTrend = Company::where('created_at', '>=', $now->copy()->subMonthsNoOverflow(11)->startOfMonth())
            ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as total")->groupBy('month')->pluck('total', 'month');

        $trend = collect(range(11, 0))->map(function ($i) use ($now, $revenueTrend, $companyTrend) {
            $m = $now->copy()->subMonthsNoOverflow($i)->format('Y-m');

            return ['month' => $m, 'revenue' => (float) ($revenueTrend[$m] ?? 0), 'new_companies' => (int) ($companyTrend[$m] ?? 0)];
        });

        $planMix = $activeSubs->groupBy(fn ($s) => $s->plan->name)->map->count();

        $topCompanies = Company::withCount(['employees' => fn ($q) => $q->where('status', 'active'), 'sites'])
            ->with('currentSubscription.plan')->orderByDesc('employees_count')->limit(6)->get()
            ->map(fn ($c) => [
                'id' => $c->id, 'name' => $c->name, 'status' => $c->status,
                'employees' => $c->employees_count, 'sites' => $c->sites_count,
                'plan' => $c->currentSubscription?->plan?->name,
            ]);

        $activity = AuditLog::with(['user:id,name', 'company:id,name'])->latest('created_at')->limit(10)->get()
            ->map(fn ($l) => [
                'id' => $l->id, 'action' => $l->action, 'user' => $l->user?->name, 'company' => $l->company?->name,
                'created_at' => $l->created_at,
            ]);

        return response()->json([
            'stats' => [
                'total_companies' => (int) $statusCounts->sum(),
                'active_companies' => (int) ($statusCounts['active'] ?? 0),
                'suspended_companies' => (int) ($statusCounts['suspended'] ?? 0),
                'inactive_companies' => (int) ($statusCounts['inactive'] ?? 0),
                'total_employees' => Employee::where('status', 'active')->count(),
                'total_sites' => Site::count(),
                'attendance_today' => Attendance::whereDate('date', $now->toDateString())->whereNotNull('punch_in_at')->count(),
                'mrr' => round($mrr, 2),
                'revenue_this_month' => (float) Subscription::where('paid_at', '>=', $monthStart)->sum('amount'),
                'trials' => $activeSubs->where('status', 'trial')->count(),
            ],
            'trend' => $trend,
            'plan_mix' => $planMix->map(fn ($v, $k) => ['name' => $k, 'value' => $v])->values(),
            'top_companies' => $topCompanies,
            'activity' => $activity,
        ]);
    }
}
