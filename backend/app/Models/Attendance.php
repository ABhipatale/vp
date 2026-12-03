<?php

namespace App\Models;

use App\Models\Concerns\BelongsToCompany;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Attendance extends Model
{
    use BelongsToCompany;

    protected $table = 'attendance';

    public const PAYABLE_STATUSES = ['present', 'late', 'overtime', 'half_day'];

    protected $fillable = [
        'company_id', 'employee_id', 'site_id', 'shift_id', 'date', 'punch_in_at', 'punch_out_at',
        'punch_in_lat', 'punch_in_lng', 'punch_in_distance_m', 'punch_in_within_fence',
        'punch_out_lat', 'punch_out_lng', 'punch_out_distance_m', 'punch_out_within_fence',
        'worked_minutes', 'overtime_minutes', 'overtime_amount', 'late_minutes', 'early_leave_minutes', 'status',
        'day_fraction', 'wage_override', 'wage_note', 'labour_cost', 'approval_status', 'source', 'auto_closed', 'notes',
    ];

    protected $casts = [
        'date' => 'date:Y-m-d',
        'punch_in_at' => 'datetime',
        'punch_out_at' => 'datetime',
        'punch_in_lat' => 'float',
        'punch_in_lng' => 'float',
        'punch_out_lat' => 'float',
        'punch_out_lng' => 'float',
        'punch_in_within_fence' => 'boolean',
        'punch_out_within_fence' => 'boolean',
        'auto_closed' => 'boolean',
        'day_fraction' => 'float',
        'labour_cost' => 'float',
        'overtime_amount' => 'float',
        'wage_override' => 'float',
    ];

    public function employee(): BelongsTo { return $this->belongsTo(Employee::class); }
    public function site(): BelongsTo { return $this->belongsTo(Site::class); }
    public function shift(): BelongsTo { return $this->belongsTo(Shift::class); }
    public function locations(): HasMany { return $this->hasMany(AttendanceLocation::class); }

    public function isOpen(): bool
    {
        return $this->punch_in_at !== null && $this->punch_out_at === null;
    }
}
