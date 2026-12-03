<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('site_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->date('date');
            $table->timestamp('punch_in_at')->nullable();
            $table->timestamp('punch_out_at')->nullable();
            $table->decimal('punch_in_lat', 10, 7)->nullable();
            $table->decimal('punch_in_lng', 10, 7)->nullable();
            $table->unsignedInteger('punch_in_distance_m')->nullable();
            $table->boolean('punch_in_within_fence')->nullable();
            $table->decimal('punch_out_lat', 10, 7)->nullable();
            $table->decimal('punch_out_lng', 10, 7)->nullable();
            $table->unsignedInteger('punch_out_distance_m')->nullable();
            $table->boolean('punch_out_within_fence')->nullable();
            $table->unsignedInteger('worked_minutes')->default(0);
            $table->unsignedInteger('overtime_minutes')->default(0);
            $table->unsignedInteger('late_minutes')->default(0);
            $table->unsignedInteger('early_leave_minutes')->default(0);
            $table->enum('status', ['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday', 'overtime'])->default('present');
            $table->decimal('day_fraction', 3, 2)->default(0);
            $table->decimal('labour_cost', 12, 2)->default(0);
            $table->enum('approval_status', ['approved', 'pending', 'rejected'])->default('approved');
            $table->enum('source', ['app', 'manual', 'system'])->default('app');
            $table->boolean('auto_closed')->default(false);
            $table->string('notes')->nullable();
            $table->timestamps();
            $table->unique(['employee_id', 'date']);
            $table->index(['company_id', 'date']);
            $table->index(['site_id', 'date']);
            $table->index(['company_id', 'approval_status']);
        });

        Schema::create('attendance_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('attendance_id')->constrained('attendance')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->enum('type', ['punch_in', 'punch_out', 'ping']);
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->decimal('accuracy_m', 8, 2)->nullable();
            $table->unsignedInteger('distance_m')->nullable();
            $table->boolean('within_fence')->nullable();
            $table->timestamp('recorded_at');
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent')->nullable();
            $table->timestamps();
            $table->index(['attendance_id', 'recorded_at']);
            $table->index(['employee_id', 'recorded_at']);
        });

        Schema::create('attendance_corrections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->foreignId('attendance_id')->nullable()->constrained('attendance')->nullOnDelete();
            $table->date('date');
            $table->timestamp('requested_punch_in_at')->nullable();
            $table->timestamp('requested_punch_out_at')->nullable();
            $table->string('requested_status', 20)->nullable();
            $table->text('reason');
            $table->enum('status', ['pending', 'approved', 'rejected'])->default('pending')->index();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('review_note')->nullable();
            $table->timestamps();
            $table->index(['company_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_corrections');
        Schema::dropIfExists('attendance_locations');
        Schema::dropIfExists('attendance');
    }
};
