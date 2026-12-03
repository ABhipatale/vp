<?php

namespace App\Http\Controllers\Api\Company;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\WhatsappMessage;
use App\Services\AuditLogger;
use App\Services\PayrollService;
use App\Services\WhatsAppService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Wage-summary WhatsApp messages: draft per worker, then open WhatsApp or send automatically. */
class WhatsAppController extends Controller
{
    private function input(Request $request): array
    {
        $company = $this->company($request);

        return $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
            'employee_ids' => ['required', 'array', 'min:1', 'max:200'],
            'employee_ids.*' => [Rule::exists('employees', 'id')->where('company_id', $company->id)->whereNull('deleted_at')],
            'language' => ['nullable', Rule::in(WhatsAppService::LANGUAGES)],
        ]);
    }

    /** Build the draft for each selected worker (nothing is saved or sent). */
    private function drafts(Request $request, array $data): array
    {
        $company = $this->company($request);
        $wa = WhatsAppService::for($company);
        $payroll = PayrollService::for($company);
        $out = [];

        foreach (Employee::with('salary')->whereIn('id', $data['employee_ids'])->orderBy('name')->get() as $e) {
            $row = ['employee' => $e->only(['id', 'name', 'employee_code']), 'phone' => $e->phone, 'to' => $wa->normalizePhone($e->phone), 'language' => $wa->languageFor($e, $data['language'] ?? null)];
            try {
                $p = $payroll->calculateRange($e, $data['from'], $data['to'], 0, false);
                if ((float) $p->gross_earnings <= 0) {
                    $row += ['ok' => false, 'error' => __('No approved wages in this period.')];
                } else {
                    $f = $wa->figures($p, $e, $row['language']);
                    $row += [
                        'ok' => true, 'payroll_id' => $p->exists ? $p->id : null,
                        'body' => $wa->body($f, $row['language']), 'figures' => collect($f)->except('_raw')->all(),
                    ];
                    $row['link'] = $row['to'] ? $wa->link($row['to'], $row['body']) : null;
                    if (! $row['to']) {
                        $row['warning'] = __('Phone number is missing or invalid.');
                    }
                }
            } catch (ValidationException $ex) {
                $row += ['ok' => false, 'error' => collect($ex->errors())->flatten()->first()];
            }
            $out[] = $row;
        }

        return $out;
    }

    public function preview(Request $request)
    {
        $data = $this->input($request);
        $company = $this->company($request);
        $wa = WhatsAppService::for($company);

        return response()->json([
            'mode' => $company->setting('whatsapp_mode'),
            'api_ready' => $wa->apiConfigured(),
            'default_language' => $wa->defaultLanguage(),
            'data' => $this->drafts($request, $data),
        ]);
    }

    /** Send (api mode) or register the links opened (link mode), and keep a log. */
    public function send(Request $request)
    {
        $data = $this->input($request);
        $data += $request->validate(['mode' => ['nullable', Rule::in(['link', 'api'])]]);
        $company = $this->company($request);
        $wa = WhatsAppService::for($company);
        $mode = $data['mode'] ?? $company->setting('whatsapp_mode');
        $results = [];

        foreach ($this->drafts($request, $data) as $d) {
            $base = ['employee_id' => $d['employee']['id'], 'employee' => $d['employee']['name']];
            if (! $d['ok'] || ! $d['to']) {
                $results[] = $base + ['status' => 'skipped', 'error' => $d['error'] ?? $d['warning'] ?? __('Phone number is missing or invalid.')];
                continue;
            }
            $log = WhatsappMessage::create([
                'employee_id' => $d['employee']['id'], 'payroll_id' => $d['payroll_id'], 'to_phone' => $d['to'], 'language' => $d['language'],
                'body' => $d['body'], 'mode' => $mode, 'status' => 'queued', 'period_start' => $data['from'], 'period_end' => $data['to'], 'created_by' => $request->user()->id,
            ]);
            if ($mode === 'api') {
                [$ok, $id, $error] = $wa->sendApi($d['to'], $d['body'], $d['language'], $d['figures']);
                $log->update(['status' => $ok ? 'sent' : 'failed', 'provider_message_id' => $id, 'error' => $error]);
                $results[] = $base + ['status' => $ok ? 'sent' : 'failed', 'error' => $error];
            } else {
                $log->update(['status' => 'opened']);
                $results[] = $base + ['status' => 'opened', 'link' => $d['link']];
            }
        }
        AuditLogger::log('whatsapp.wage_messages', null, null, ['mode' => $mode, 'count' => count($results), 'from' => $data['from'], 'to' => $data['to']]);

        $sent = collect($results)->where('status', 'sent')->count();

        return response()->json([
            'mode' => $mode,
            'results' => $results,
            'summary' => ['sent' => $sent, 'failed' => collect($results)->where('status', 'failed')->count(), 'skipped' => collect($results)->where('status', 'skipped')->count(), 'opened' => collect($results)->where('status', 'opened')->count()],
        ]);
    }

    /** Send a test message to the admin's own number to verify the API settings. */
    public function test(Request $request)
    {
        $data = $request->validate(['phone' => ['required', 'string', 'max:25']]);
        $wa = WhatsAppService::for($this->company($request));
        $to = $wa->normalizePhone($data['phone']);
        if (! $to) {
            throw ValidationException::withMessages(['phone' => __('Phone number is missing or invalid.')]);
        }
        $f = ['name' => $request->user()->name, 'from' => now()->subDays(6)->format('d M Y'), 'to' => now()->format('d M Y'), 'days' => '6', 'earned' => '4,500', 'advance' => '500', 'net' => '4,000', 'balance' => '4,000'];
        [$ok, $id, $error] = $wa->sendApi($to, __('Test message from :app — WhatsApp sending is working.', ['app' => config('app.name')]), $wa->defaultLanguage(), $f);
        if (! $ok) {
            throw ValidationException::withMessages(['whatsapp' => $error]);
        }

        return response()->json(['message' => __('Test message sent.'), 'id' => $id]);
    }

    public function log(Request $request)
    {
        return response()->json(
            WhatsappMessage::with('employee:id,name,employee_code')
                ->when($request->query('employee_id'), fn ($q, $e) => $q->where('employee_id', $e))
                ->latest()->paginate($this->perPage($request))
        );
    }
}
