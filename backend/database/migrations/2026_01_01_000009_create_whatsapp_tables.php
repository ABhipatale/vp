<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->string('preferred_language', 2)->nullable()->after('phone'); // en | hi | mr (overrides company default)
        });

        Schema::table('companies', function (Blueprint $table) {
            $table->text('whatsapp_token')->nullable()->after('settings'); // encrypted; never returned by the API
        });

        Schema::create('whatsapp_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('payroll_id')->nullable()->constrained()->nullOnDelete();
            $table->string('to_phone', 20);
            $table->string('language', 2);
            $table->text('body');
            $table->enum('mode', ['link', 'api']);
            $table->enum('status', ['opened', 'queued', 'sent', 'failed'])->index();
            $table->string('provider_message_id')->nullable();
            $table->string('error')->nullable();
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['company_id', 'created_at']);
            $table->index(['employee_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_messages');
        Schema::table('companies', fn (Blueprint $t) => $t->dropColumn('whatsapp_token'));
        Schema::table('employees', fn (Blueprint $t) => $t->dropColumn('preferred_language'));
    }
};
