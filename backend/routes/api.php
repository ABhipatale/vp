<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Company;
use App\Http\Controllers\Api\Employee\EmployeeAppController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\Platform;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('health', fn () => ['status' => 'ok', 'time' => now()->toIso8601String()]);

    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::get('branding', fn () => response()->json(\App\Models\SystemSetting::branding()))->middleware('throttle:api');

    Route::middleware(['auth:sanctum', 'tenant', 'throttle:api'])->group(function () {
        // ---------- Shared
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/profile', [AuthController::class, 'updateProfile']);
        Route::put('auth/password', [AuthController::class, 'changePassword']);
        Route::get('notifications', [NotificationController::class, 'index']);
        Route::post('notifications/read-all', [NotificationController::class, 'readAll']);
        Route::post('notifications/{id}/read', [NotificationController::class, 'read']);

        // ---------- Super Admin (platform)
        Route::prefix('platform')->middleware('role:super_admin')->group(function () {
            Route::get('dashboard', Platform\PlatformDashboardController::class);
            Route::apiResource('companies', Platform\CompanyController::class);
            Route::post('companies/{company}/status', [Platform\CompanyController::class, 'updateStatus']);
            Route::apiResource('plans', Platform\PlanController::class)->except('show');
            Route::get('subscriptions', [Platform\SubscriptionController::class, 'index']);
            Route::post('subscriptions', [Platform\SubscriptionController::class, 'store']);
            Route::put('subscriptions/{subscription}', [Platform\SubscriptionController::class, 'update']);
            Route::get('audit-logs', [Platform\PlatformAuditController::class, 'index']);
            Route::get('settings', [Platform\PlatformAuditController::class, 'settings']);
            Route::put('settings', [Platform\PlatformAuditController::class, 'updateSettings']);
            Route::post('settings/logo', [Platform\PlatformAuditController::class, 'uploadLogo']);
            Route::delete('settings/logo', [Platform\PlatformAuditController::class, 'removeLogo']);
        });

        // ---------- Company Admin
        Route::prefix('company')->middleware('role:company_admin')->group(function () {
            Route::get('dashboard', Company\DashboardController::class);
            Route::get('lookups', [Company\SetupController::class, 'lookups']);
            Route::get('geocode/search', [Company\GeocodeController::class, 'search'])->middleware('throttle:geocode');
            Route::get('geocode/reverse', [Company\GeocodeController::class, 'reverse'])->middleware('throttle:geocode');

            Route::get('settings', [Company\CompanySettingsController::class, 'show']);
            Route::post('settings', [Company\CompanySettingsController::class, 'update']);
            Route::post('admins', [Company\CompanySettingsController::class, 'storeAdmin']);
            Route::post('admins/{id}/toggle', [Company\CompanySettingsController::class, 'toggleAdmin']);
            Route::get('audit-logs', [Company\CompanySettingsController::class, 'auditLogs']);

            Route::apiResource('employees', Company\EmployeeController::class);
            Route::post('employees/{employee}/salary', [Company\EmployeeController::class, 'salary']);
            Route::post('employees/{employee}/account', [Company\EmployeeController::class, 'account']);
            Route::post('employees/{employee}/assign', [Company\EmployeeController::class, 'assign']);
            Route::get('employees/{employee}/statement', [Company\PayrollController::class, 'statement']);

            Route::get('site-cashflow', [Company\SiteController::class, 'cashflow']);
            Route::apiResource('sites', Company\SiteController::class);
            Route::post('sites/{site}/assign', [Company\SiteController::class, 'assign']);
            Route::delete('sites/{site}/employees/{employee}', [Company\SiteController::class, 'unassign']);
            Route::get('sites/{site}/finance', [Company\SiteController::class, 'finance']);

            Route::get('projects', [Company\SetupController::class, 'projects']);
            Route::post('projects', [Company\SetupController::class, 'storeProject']);
            Route::put('projects/{project}', [Company\SetupController::class, 'updateProject']);
            Route::delete('projects/{project}', [Company\SetupController::class, 'destroyProject']);
            Route::get('shifts', [Company\SetupController::class, 'shifts']);
            Route::post('shifts', [Company\SetupController::class, 'storeShift']);
            Route::put('shifts/{shift}', [Company\SetupController::class, 'updateShift']);
            Route::delete('shifts/{shift}', [Company\SetupController::class, 'destroyShift']);
            Route::get('holidays', [Company\SetupController::class, 'holidays']);
            Route::post('holidays', [Company\SetupController::class, 'storeHoliday']);
            Route::delete('holidays/{holiday}', [Company\SetupController::class, 'destroyHoliday']);

            Route::get('attendance', [Company\AttendanceController::class, 'index']);
            Route::get('attendance/live', [Company\AttendanceController::class, 'live']);
            Route::get('attendance/locations', [Company\AttendanceController::class, 'locations']);
            Route::post('attendance/adjust', [Company\AttendanceController::class, 'adjust']);
            Route::post('attendance/bulk-review', [Company\AttendanceController::class, 'bulkReview']);
            Route::post('attendance', [Company\AttendanceController::class, 'store']);
            Route::get('attendance/{attendance}', [Company\AttendanceController::class, 'show']);
            Route::put('attendance/{attendance}', [Company\AttendanceController::class, 'update']);
            Route::post('attendance/{attendance}/review', [Company\AttendanceController::class, 'review']);

            Route::get('corrections', [Company\RequestsController::class, 'corrections']);
            Route::post('corrections/{correction}/review', [Company\RequestsController::class, 'reviewCorrection']);
            Route::get('leaves', [Company\RequestsController::class, 'leaves']);
            Route::post('leaves/{leave}/review', [Company\RequestsController::class, 'reviewLeave']);

            Route::get('wages/register', [Company\WageController::class, 'register']);
            Route::get('wages/summary', [Company\WageController::class, 'summary']);
            Route::post('wages/prepare', [Company\WageController::class, 'prepare']);
            Route::post('payroll/{payroll}/settle', [Company\WageController::class, 'settle']);
            Route::post('whatsapp/preview', [Company\WhatsAppController::class, 'preview'])->middleware('throttle:30,1');
            Route::post('whatsapp/send', [Company\WhatsAppController::class, 'send'])->middleware('throttle:12,1');
            Route::post('whatsapp/test', [Company\WhatsAppController::class, 'test'])->middleware('throttle:5,1');
            Route::get('whatsapp/log', [Company\WhatsAppController::class, 'log']);
            Route::get('payroll', [Company\PayrollController::class, 'index']);
            Route::post('payroll/generate', [Company\PayrollController::class, 'generate']);
            Route::post('payroll/finalize-all', [Company\PayrollController::class, 'finalizeAll']);
            Route::get('payroll/{payroll}', [Company\PayrollController::class, 'show']);
            Route::put('payroll/{payroll}', [Company\PayrollController::class, 'update']);
            Route::post('payroll/{payroll}/finalize', [Company\PayrollController::class, 'finalize']);
            Route::post('payroll/{payroll}/reopen', [Company\PayrollController::class, 'reopen']);
            Route::post('payroll/{payroll}/pay', [Company\PayrollController::class, 'pay']);
            Route::get('salary-payments', [Company\PayrollController::class, 'payments']);

            Route::get('advances', [Company\LedgerController::class, 'advances']);
            Route::post('advances', [Company\LedgerController::class, 'storeAdvance']);
            Route::put('advances/{advance}', [Company\LedgerController::class, 'updateAdvance']);
            Route::delete('advances/{advance}', [Company\LedgerController::class, 'destroyAdvance']);

            Route::get('expenses', [Company\LedgerController::class, 'expenses']);
            Route::post('expenses', [Company\LedgerController::class, 'storeExpense']);
            Route::post('expenses/{expense}', [Company\LedgerController::class, 'updateExpense']); // POST for multipart
            Route::delete('expenses/{expense}', [Company\LedgerController::class, 'destroyExpense']);

            Route::get('client-payments', [Company\LedgerController::class, 'clientPayments']);
            Route::post('client-payments', [Company\LedgerController::class, 'storeClientPayment']);
            Route::put('client-payments/{clientPayment}', [Company\LedgerController::class, 'updateClientPayment']);
            Route::delete('client-payments/{clientPayment}', [Company\LedgerController::class, 'destroyClientPayment']);

            Route::get('reports/{type}', [Company\ReportController::class, 'show']);
        });

        // ---------- Employee
        Route::prefix('me')->middleware('role:employee')->group(function () {
            Route::get('dashboard', [EmployeeAppController::class, 'dashboard']);
            Route::post('punch-in', [EmployeeAppController::class, 'punchIn'])->middleware('throttle:punch');
            Route::post('punch-out', [EmployeeAppController::class, 'punchOut'])->middleware('throttle:punch');
            Route::post('location-ping', [EmployeeAppController::class, 'ping'])->middleware('throttle:ping');
            Route::post('consent', [EmployeeAppController::class, 'consent']);
            Route::get('attendance', [EmployeeAppController::class, 'attendance']);
            Route::get('payslips', [EmployeeAppController::class, 'payslips']);
            Route::get('advances', [EmployeeAppController::class, 'advances']);
            Route::get('profile', [EmployeeAppController::class, 'profile']);
            Route::get('leaves', [EmployeeAppController::class, 'leaves']);
            Route::post('leaves', [EmployeeAppController::class, 'storeLeave']);
            Route::post('leaves/{id}/cancel', [EmployeeAppController::class, 'cancelLeave']);
            Route::get('corrections', [EmployeeAppController::class, 'corrections']);
            Route::post('corrections', [EmployeeAppController::class, 'storeCorrection']);
        });
    });
});
