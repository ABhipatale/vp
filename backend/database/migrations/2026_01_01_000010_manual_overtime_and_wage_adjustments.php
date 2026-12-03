<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Overtime is no longer calculated automatically from punch times. Admins add it per day when it happened,
 * can override a single day's wage, and can add bonus / deduction lines to a settlement after calculating.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendance', function (Blueprint $table) {
            $table->decimal('overtime_amount', 12, 2)->default(0)->after('overtime_minutes'); // manual overtime pay for the day
            $table->decimal('wage_override', 12, 2)->nullable()->after('day_fraction');       // replaces rate × day fraction when set
            $table->string('wage_note')->nullable()->after('wage_override');
        });

        Schema::table('payrolls', function (Blueprint $table) {
            $table->json('adjustments')->nullable()->after('other_deductions'); // [{label, amount}] + bonus / − deduction
        });
    }

    public function down(): void
    {
        Schema::table('attendance', fn (Blueprint $t) => $t->dropColumn(['overtime_amount', 'wage_override', 'wage_note']));
        Schema::table('payrolls', fn (Blueprint $t) => $t->dropColumn('adjustments'));
    }
};
