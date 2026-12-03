<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttendanceLocation extends Model
{
    use BelongsToCompany;

    protected $fillable = ['company_id', 'attendance_id', 'employee_id', 'type', 'latitude', 'longitude', 'accuracy_m', 'distance_m', 'within_fence', 'recorded_at', 'ip_address', 'user_agent'];

    protected $casts = ['recorded_at' => 'datetime', 'within_fence' => 'boolean', 'latitude' => 'float', 'longitude' => 'float', 'accuracy_m' => 'float'];

    public function attendance(): BelongsTo { return $this->belongsTo(Attendance::class); }
    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
}
