<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\Project;
use App\Models\Shift;
use App\Models\Site;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Projects, shifts, holidays and dropdown lookups. */
class SetupController extends Controller
{
    public function lookups()
    {
        return response()->json([
            'sites' => Site::orderBy('name')->get(['id', 'name', 'status', 'latitude', 'longitude', 'geofence_radius_m']),
            'employees' => Employee::where('status', 'active')->orderBy('name')->get(['id', 'name', 'employee_code', 'designation']),
            'shifts' => Shift::orderBy('name')->get(),
            'projects' => Project::orderBy('name')->get(['id', 'name']),
            'departments' => Employee::whereNotNull('department')->distinct()->orderBy('department')->pluck('department'),
        ]);
    }

    // ---- Projects
    public function projects()
    {
        return response()->json(Project::withCount('sites')->orderByDesc('created_at')->get());
    }

    public function storeProject(Request $request)
    {
        $p = Project::create($this->projectRules($request));
        AuditLogger::log('project.created', $p);

        return response()->json($p, 201);
    }

    public function updateProject(Request $request, Project $project)
    {
        $project->fill($this->projectRules($request));
        AuditLogger::changes('project.updated', $project);
        $project->save();

        return response()->json($project);
    }

    public function destroyProject(Project $project)
    {
        $project->delete();
        AuditLogger::log('project.deleted', $project);

        return response()->json(['message' => __('Project archived')]);
    }

    private function projectRules(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'client_name' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'contract_value' => ['nullable', 'numeric', 'min:0'],
            'status' => ['required', Rule::in(['planning', 'active', 'on_hold', 'completed', 'cancelled'])],
        ]);
    }

    // ---- Shifts
    public function shifts()
    {
        return response()->json(Shift::orderBy('start_time')->get());
    }

    public function storeShift(Request $request)
    {
        $data = $this->shiftRules($request);
        if (! empty($data['is_default'])) {
            Shift::query()->update(['is_default' => false]);
        }
        $s = Shift::create($data);
        AuditLogger::log('shift.created', $s);

        return response()->json($s, 201);
    }

    public function updateShift(Request $request, Shift $shift)
    {
        $data = $this->shiftRules($request);
        if (! empty($data['is_default'])) {
            Shift::where('id', '!=', $shift->id)->update(['is_default' => false]);
        }
        $shift->fill($data);
        AuditLogger::changes('shift.updated', $shift);
        $shift->save();

        return response()->json($shift);
    }

    public function destroyShift(Shift $shift)
    {
        $shift->delete();

        return response()->json(['message' => __('Shift deleted')]);
    }

    private function shiftRules(Request $request): array
    {
        $v = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i'],
            'grace_minutes' => ['required', 'integer', 'min:0', 'max:240'],
            'half_day_minutes' => ['required', 'integer', 'min:30', 'max:1440'],
            'full_day_minutes' => ['required', 'integer', 'min:60', 'max:1440', 'gte:half_day_minutes'],
            'overtime_after_minutes' => ['nullable', 'integer', 'min:60', 'max:1440'], // deprecated: overtime is entered manually per day
            'is_default' => ['boolean'],
        ]);
        $v['overtime_after_minutes'] ??= $request->route('shift')?->overtime_after_minutes ?? 540;

        return $v;
    }

    // ---- Holidays
    public function holidays(Request $request)
    {
        $year = (int) $request->query('year', now()->year);

        return response()->json(Holiday::whereYear('date', $year)->orderBy('date')->get());
    }

    public function storeHoliday(Request $request)
    {
        $companyId = $this->company($request)->id;
        $data = $request->validate([
            'date' => ['required', 'date', Rule::unique('holidays')->where('company_id', $companyId)],
            'name' => ['required', 'string', 'max:120'],
            'is_paid' => ['boolean'],
        ]);
        $h = Holiday::create($data);
        AuditLogger::log('holiday.created', $h);

        return response()->json($h, 201);
    }

    public function destroyHoliday(Holiday $holiday)
    {
        $holiday->delete();

        return response()->json(['message' => __('Holiday removed')]);
    }
}
