<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Structured line details (days, hours, rate) so clients can localize payslip lines. */
    public function up(): void
    {
        Schema::table('payroll_items', function (Blueprint $table) {
            $table->json('meta')->nullable()->after('amount');
        });
    }

    public function down(): void
    {
        Schema::table('payroll_items', fn (Blueprint $table) => $table->dropColumn('meta'));
    }
};
