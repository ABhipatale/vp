<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttendanceCorrection extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'employee_id', 'attendance_id', 'date', 'requested_punch_in_at', 'requested_punch_out_at', 'requested_status', 'reason', 'status', 'requested_by', 'reviewed_by', 'reviewed_at', 'review_note'];

    protected $casts = ['date' => 'date:Y-m-d', 'requested_punch_in_at' => 'datetime', 'requested_punch_out_at' => 'datetime', 'reviewed_at' => 'datetime'];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
    public function attendance(): BelongsTo { return $this->belongsTo(Attendance::class); }
    public function requester(): BelongsTo { return $this->belongsTo(User::class, 'requested_by'); }
}
