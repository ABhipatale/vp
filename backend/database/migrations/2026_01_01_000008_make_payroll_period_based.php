<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Wages are settled for any date range (weekly, 10 days, monthly…), not only per calendar month.
 * Overlapping periods for the same employee are prevented in PayrollService.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payrolls', function (Blueprint $table) {
            $table->index('employee_id', 'payrolls_employee_id_idx'); // keep FK index before dropping the unique
        });
        Schema::table('payrolls', function (Blueprint $table) {
            $table->dropUnique(['employee_id', 'month']);
            $table->index(['employee_id', 'period_start', 'period_end']);
            $table->index(['company_id', 'period_start', 'period_end']);
        });
    }

    public function down(): void
    {
        Schema::table('payrolls', function (Blueprint $table) {
            $table->dropIndex(['employee_id', 'period_start', 'period_end']);
            $table->dropIndex(['company_id', 'period_start', 'period_end']);
            $table->unique(['employee_id', 'month']);
        });
    }
};
