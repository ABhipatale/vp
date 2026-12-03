<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Employee;
use App\Models\Payroll;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;

/**
 * Builds wage-summary messages (English / Hindi / Marathi) and delivers them over WhatsApp:
 *  - link mode: a wa.me deep link that opens WhatsApp with the text typed (one tap to send)
 *  - api mode : WhatsApp Business Cloud API (fully automatic) using the company's own credentials
 */
class WhatsAppService
{
    public const LANGUAGES = ['en', 'hi', 'mr'];
    private const GRAPH = 'https://graph.facebook.com/v21.0';

    public function __construct(private readonly Company $company) {}

    public static function for(Company $company): self
    {
        return new self($company);
    }

    public function defaultLanguage(): string
    {
        $l = $this->company->setting('whatsapp_language');

        return in_array($l, self::LANGUAGES, true) ? $l : 'en';
    }

    public function languageFor(Employee $employee, ?string $override = null): string
    {
        foreach ([$override, $employee->preferred_language] as $l) {
            if (in_array($l, self::LANGUAGES, true)) {
                return $l;
            }
        }

        return $this->defaultLanguage();
    }

    /** Digits only with country code, or null when the number cannot be a mobile number. */
    public function normalizePhone(?string $phone): ?string
    {
        $d = preg_replace('/\D+/', '', (string) $phone);
        $cc = preg_replace('/\D+/', '', (string) ($this->company->setting('whatsapp_country_code') ?: '91'));
        if ($d === '') {
            return null;
        }
        $d = ltrim($d, '0');
        if (strlen($d) === 10) {
            $d = $cc.$d;
        }

        return strlen($d) >= 11 && strlen($d) <= 15 ? $d : null;
    }

    /** Indian digit grouping without decimals when whole: 1234567.5 → 12,34,567.50 */
    public static function inr(float $n): string
    {
        $neg = $n < 0;
        $n = abs($n);
        $whole = (int) floor($n);
        $dec = round($n - $whole, 2);
        $s = (string) $whole;
        if (strlen($s) > 3) {
            $s = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', substr($s, 0, -3)).','.substr($s, -3);
        }
        $out = $s.($dec > 0 ? ltrim(number_format($dec, 2), '0') : '');

        return ($neg ? '-' : '').$out;
    }

    /** Figures used by the message, from a (draft, saved or paid) settlement. */
    public function figures(Payroll $p, Employee $employee, string $lang = 'en'): array
    {
        $payable = (float) $p->payable_days;
        $perDay = $payable > 0 ? $p->basic_earnings / $payable : (float) $p->rate;
        $isDraft = ! $p->exists || $p->status === 'draft';
        $advanceLeft = max(0, $employee->outstandingAdvance() - ($isDraft ? (float) $p->advance_deduction : 0));

        return [
            'name' => $employee->name,
            'company' => $this->company->name,
            'from' => Carbon::parse($p->period_start)->locale($lang)->translatedFormat('d M Y'),
            'to' => Carbon::parse($p->period_end)->locale($lang)->translatedFormat('d M Y'),
            'days' => rtrim(rtrim(number_format($payable, 1), '0'), '.'),
            'rate' => self::inr($perDay),
            'earned' => self::inr((float) $p->gross_earnings),
            'overtime' => self::inr((float) $p->overtime_amount),
            'advance' => self::inr((float) $p->advance_deduction),
            'other' => self::inr((float) $p->other_deductions),
            'net' => self::inr((float) $p->net_payable),
            'paid' => self::inr((float) $p->paid_amount),
            'balance' => self::inr(max(0, (float) $p->net_payable - (float) $p->paid_amount)),
            'advance_left' => self::inr($advanceLeft),
            '_raw' => ['overtime' => (float) $p->overtime_amount, 'advance' => (float) $p->advance_deduction, 'other' => (float) $p->other_deductions, 'paid' => (float) $p->paid_amount, 'advance_left' => $advanceLeft],
        ];
    }

    /** The message text. Uses the company's custom template for that language when set, else the default draft. */
    public function body(array $f, string $lang): string
    {
        $custom = trim((string) (($this->company->setting('whatsapp_templates') ?? [])[$lang] ?? ''));
        if ($custom !== '') {
            $map = [];
            foreach ($f as $k => $v) {
                if ($k !== '_raw') {
                    $map['{'.$k.'}'] = (string) $v;
                }
            }

            return strtr($custom, $map);
        }

        $r = $f['_raw'];
        $t = fn ($key) => trans("whatsapp.$key", collect($f)->except('_raw')->all(), $lang);
        $lines = [$t('greeting'), $t('intro'), '', $t('days')];
        if ($r['overtime'] > 0) {
            $lines[] = $t('overtime');
        }
        $lines[] = $t('earned');
        if ($r['advance'] > 0) {
            $lines[] = $t('advance');
        }
        if ($r['other'] > 0) {
            $lines[] = $t('other');
        }
        $lines[] = '';
        $lines[] = $t('net');
        if ($r['paid'] > 0) {
            $lines[] = $t('paid');
            $lines[] = $t('balance');
        }
        if ($r['advance_left'] > 0) {
            $lines[] = '';
            $lines[] = $t('advance_left');
        }
        $lines[] = '';
        $lines[] = $t('thanks');

        return implode("\n", $lines);
    }

    public function link(string $phone, string $body): string
    {
        return 'https://wa.me/'.$phone.'?text='.rawurlencode($body);
    }

    public function apiConfigured(): bool
    {
        return (bool) ($this->company->setting('whatsapp_phone_number_id') && $this->company->whatsapp_token);
    }

    /** Send through the WhatsApp Business Cloud API. Returns [ok, providerMessageId|null, error|null]. */
    public function sendApi(string $phone, string $body, string $lang, array $f): array
    {
        if (! $this->apiConfigured()) {
            return [false, null, __('WhatsApp automatic sending is not configured. Add the Phone Number ID and Access Token in Settings → WhatsApp.')];
        }
        $template = ($this->company->setting('whatsapp_api_templates') ?? [])[$lang] ?? '';
        $payload = ['messaging_product' => 'whatsapp', 'to' => $phone];
        if ($template !== '') {
            // Approved template with 8 body variables: name, from, to, days, earned, advance, net, balance
            $vars = [$f['name'], $f['from'], $f['to'], $f['days'], '₹'.$f['earned'], '₹'.$f['advance'], '₹'.$f['net'], '₹'.$f['balance']];
            $payload += ['type' => 'template', 'template' => [
                'name' => $template,
                'language' => ['code' => $lang],
                'components' => [['type' => 'body', 'parameters' => array_map(fn ($v) => ['type' => 'text', 'text' => (string) ($v === '' ? '-' : $v)], $vars)]],
            ]];
        } else {
            // Free-form text is delivered only inside WhatsApp's 24-hour customer-service window
            $payload += ['type' => 'text', 'text' => ['preview_url' => false, 'body' => $body]];
        }

        try {
            $res = Http::withToken($this->company->whatsapp_token)->timeout(15)
                ->post(self::GRAPH.'/'.$this->company->setting('whatsapp_phone_number_id').'/messages', $payload);
        } catch (\Throwable $e) {
            return [false, null, __('Could not reach WhatsApp. Please try again.')];
        }

        if ($res->successful()) {
            return [true, $res->json('messages.0.id'), null];
        }

        return [false, null, substr((string) ($res->json('error.message') ?? 'WhatsApp error '.$res->status()), 0, 240)];
    }
}
