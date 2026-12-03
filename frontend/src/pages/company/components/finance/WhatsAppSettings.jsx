import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, CheckCircle2, Copy, KeyRound, Languages, MessageSquareText, RotateCcw, Send, ShieldCheck, Undo2, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useMutation } from '@/hooks/useMutation'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/tabs'
import { WaBubble, WhatsAppIcon } from './WaBubble'
import { API_TEMPLATE_TEXT, DEFAULT_TEMPLATE, PLACEHOLDERS, WA_LANGS, fillTemplate } from './whatsappContent'

const pick = (obj, langs = WA_LANGS) => Object.fromEntries(langs.map((l) => [l.code, (obj && obj[l.code]) || '']))
const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => String(v).trim() !== ''))

function CopyButton({ text, label }) {
  const { t } = useTranslation('finance')
  const [done, setDone] = useState(false)
  return (
    <Button type="button" size="sm" variant="ghost" className="h-7 shrink-0 px-2 text-xs"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast.error(t('wa.copyFailed')) } }}>
      {done ? <Check className="text-success" /> : <Copy />}{done ? t('wa.copied') : label}
    </Button>
  )
}

/** Delivery method choice card. */
function Choice({ active, onClick, icon: Icon, title, text, badge }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick}
      className={cn('flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition hover:bg-accent/40',
        active && 'border-primary bg-primary/[0.04] ring-1 ring-primary/30')}>
      <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', active ? 'border-primary/30 bg-primary/10 text-primary' : 'text-muted-foreground')}><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold">{title}{badge}</span>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">{text}</span>
      </span>
      <span className={cn('mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', active ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
        {active && <Check className="h-3 w-3" />}
      </span>
    </button>
  )
}

export default function WhatsAppSettings({ data, onSaved }) {
  const { t } = useTranslation('finance')
  const { user } = useAuth()
  const c = data.company
  const saved = data.settings
  const m = useMutation()
  const test = useMutation()

  const [f, setF] = useState({
    language: saved.whatsapp_language || 'en',
    mode: saved.whatsapp_mode || 'link',
    phoneNumberId: saved.whatsapp_phone_number_id || '',
    countryCode: saved.whatsapp_country_code || '91',
    templates: pick(saved.whatsapp_templates),
    apiTemplates: pick(saved.whatsapp_api_templates),
  })
  const [tokenInput, setTokenInput] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [clearToken, setClearToken] = useState(false)
  const [tplLang, setTplLang] = useState(saved.whatsapp_language || 'en')
  const [testPhone, setTestPhone] = useState(user?.phone || '')
  const textarea = useRef(null)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const setTpl = (lang, v) => setF((x) => ({ ...x, templates: { ...x.templates, [lang]: v } }))
  const er = (k) => m.errors[`settings.${k}`]

  const tokenSet = data.whatsapp_token_set && !clearToken
  const showTokenInput = !tokenSet || replacing
  const apiSaved = !!(data.whatsapp_token_set && saved.whatsapp_phone_number_id && saved.whatsapp_mode === 'api')

  const custom = f.templates[tplLang]
  const previewText = useMemo(() => fillTemplate(custom.trim() ? custom : DEFAULT_TEMPLATE[tplLang], tplLang, c.name), [custom, tplLang, c.name])

  const insert = (key) => {
    const el = textarea.current
    const tag = `{${key}}`
    if (!el) return setTpl(tplLang, `${custom}${tag}`)
    const base = custom
    const a = el.selectionStart ?? base.length
    const b = el.selectionEnd ?? base.length
    setTpl(tplLang, base.slice(0, a) + tag + base.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length) })
  }

  const save = async (e) => {
    e.preventDefault()
    const body = {
      name: c.name, timezone: c.timezone, currency: c.currency, email: c.email, phone: c.phone, address: c.address, gst_number: c.gst_number,
      settings: {
        ...saved,
        whatsapp_language: f.language, whatsapp_mode: f.mode,
        whatsapp_phone_number_id: f.phoneNumberId.trim(), whatsapp_country_code: f.countryCode.trim() || '91',
        whatsapp_templates: clean(f.templates), whatsapp_api_templates: clean(f.apiTemplates),
      },
    }
    // The token is write-only: only sent when the admin typed a new one (or asked to remove it).
    if (tokenInput.trim()) body.whatsapp_token = tokenInput.trim()
    if (clearToken) body.clear_whatsapp_token = true
    const res = await m.run('post', '/company/settings', body, { success: t('settings.whatsapp.saved') })
    setTokenInput(''); setReplacing(false); setClearToken(false)
    onSaved(res)
  }

  const sendTest = async (e) => {
    e.preventDefault()
    await test.run('post', '/company/whatsapp/test', { phone: testPhone }, { success: (r) => r.message || t('settings.whatsapp.testSent') })
  }

  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-2">
      <div className="space-y-6">
        <Panel title={<span className="flex items-center gap-2"><Languages className="h-4 w-4 text-primary" />{t('settings.whatsapp.deliveryTitle')}</span>} description={t('settings.whatsapp.deliveryText')}>
          <div className="space-y-5">
            <Field label={t('settings.whatsapp.language')} hint={t('settings.whatsapp.languageHint')}>
              <div className="pt-0.5">
                <Segmented value={f.language} onChange={(v) => set('language', v)} className="max-w-full"
                  options={WA_LANGS.map((l) => ({ value: l.code, label: l.label }))} />
              </div>
            </Field>

            <div role="radiogroup" aria-label={t('settings.whatsapp.method')} className="space-y-2.5">
              <p className="text-[13px] font-medium">{t('settings.whatsapp.method')}</p>
              <Choice active={f.mode === 'link'} onClick={() => set('mode', 'link')} icon={WhatsAppIcon}
                title={t('settings.whatsapp.modeLink')} text={t('settings.whatsapp.modeLinkText')} badge={<Badge tone="success">{t('settings.whatsapp.noSetup')}</Badge>} />
              <Choice active={f.mode === 'api'} onClick={() => set('mode', 'api')} icon={Zap}
                title={t('settings.whatsapp.modeApi')} text={t('settings.whatsapp.modeApiText')} badge={<Badge tone="info">{t('settings.whatsapp.needsApi')}</Badge>} />
            </div>

            <Field label={t('settings.whatsapp.countryCode')} hint={t('settings.whatsapp.countryCodeHint')} error={er('whatsapp_country_code')} className="max-w-[10rem]">
              <Input inputMode="numeric" value={f.countryCode} onChange={(e) => set('countryCode', e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="91" />
            </Field>
          </div>
        </Panel>

        {f.mode === 'api' && (
          <Panel title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" />{t('settings.whatsapp.apiTitle')}</span>} description={t('settings.whatsapp.apiText')}>
            <div className="space-y-5">
              <Field label={t('settings.whatsapp.phoneId')} hint={t('settings.whatsapp.phoneIdHint')} error={er('whatsapp_phone_number_id')}>
                <Input inputMode="numeric" value={f.phoneNumberId} onChange={(e) => set('phoneNumberId', e.target.value.replace(/\D/g, ''))} placeholder="109876543210123" autoComplete="off" />
              </Field>

              <div className="space-y-1.5">
                <p className="text-[13px] font-medium">{t('settings.whatsapp.token')}</p>
                {tokenSet && !replacing ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-success/[0.06] px-3 py-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                    <span className="flex-1 text-[13px] font-medium text-success">{t('settings.whatsapp.tokenSaved')}</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setReplacing(true)}>{t('settings.whatsapp.replace')}</Button>
                    <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setClearToken(true)}>{t('settings.whatsapp.removeToken')}</Button>
                  </div>
                ) : clearToken ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/30 bg-warning/[0.07] px-3 py-2.5 text-[13px]">
                    <span className="flex-1">{t('settings.whatsapp.tokenWillRemove')}</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setClearToken(false)}><Undo2 />{t('settings.whatsapp.undo')}</Button>
                  </div>
                ) : null}
                {showTokenInput && !clearToken && (
                  <div className="space-y-1.5">
                    <Input type="password" autoComplete="new-password" spellCheck={false} value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder={t('settings.whatsapp.tokenPh')} />
                    {replacing && <button type="button" className="text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => { setReplacing(false); setTokenInput('') }}>{t('common:actions.cancel')}</button>}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{t('settings.whatsapp.tokenHint')}</p>
                {m.errors.whatsapp_token && <p className="text-xs font-medium text-destructive">{m.errors.whatsapp_token}</p>}
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-medium">{t('settings.whatsapp.templates')}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{t('settings.whatsapp.templatesHint')}</p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {WA_LANGS.map((l) => (
                    <Field key={l.code} label={l.label} error={er(`whatsapp_api_templates.${l.code}`)}>
                      <Input value={f.apiTemplates[l.code]} onChange={(e) => setF((x) => ({ ...x, apiTemplates: { ...x.apiTemplates, [l.code]: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') } }))}
                        placeholder={`wage_summary_${l.code}`} spellCheck={false} />
                    </Field>
                  ))}
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[12.5px] font-medium">{t('settings.whatsapp.variablesTitle')}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{t('settings.whatsapp.variables')}</p>
                  <div className="mt-3 space-y-2.5">
                    {WA_LANGS.map((l) => (
                      <div key={l.code} className="rounded-md border bg-card p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">{l.label}</span>
                          <CopyButton text={API_TEMPLATE_TEXT[l.code]} label={t('wa.copy')} />
                        </div>
                        <p className="mt-1 break-words font-mono text-[11.5px] leading-relaxed">{API_TEMPLATE_TEXT[l.code]}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="flex gap-2 rounded-lg border border-warning/30 bg-warning/[0.07] p-2.5 text-[12px] leading-relaxed">
                  <span aria-hidden>ℹ️</span><span>{t('settings.whatsapp.window24')}</span>
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-dashed p-3.5">
                <p className="text-[13px] font-medium">{t('settings.whatsapp.testTitle')}</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input type="tel" inputMode="tel" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="98765 43210" className="sm:flex-1" aria-label={t('settings.whatsapp.testTitle')}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (apiSaved && testPhone.trim()) sendTest(e) } }} />
                  <Button type="button" variant="outline" onClick={sendTest} disabled={!apiSaved || !testPhone.trim()} loading={test.loading}><Send />{t('settings.whatsapp.testBtn')}</Button>
                </div>
                <p className="text-xs text-muted-foreground">{apiSaved ? t('settings.whatsapp.testHint') : t('settings.whatsapp.testNeedsSave')}</p>
                {test.errors.whatsapp && <p className="text-xs font-medium text-destructive">{test.errors.whatsapp}</p>}
              </div>
            </div>
          </Panel>
        )}
      </div>

      <div className="space-y-6">
        <Panel title={<span className="flex items-center gap-2"><MessageSquareText className="h-4 w-4 text-primary" />{t('settings.whatsapp.wordingTitle')}</span>} description={t('settings.whatsapp.wordingText')}>
          <div className="space-y-4">
            <Segmented value={tplLang} onChange={setTplLang} className="max-w-full" options={WA_LANGS.map((l) => ({ value: l.code, label: l.label }))} />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-medium">{t('settings.whatsapp.yourText')}</p>
                {!custom.trim() && <Badge tone="neutral">{t('settings.whatsapp.usingDefault')}</Badge>}
              </div>
              <Textarea ref={textarea} rows={11} value={custom} onChange={(e) => setTpl(tplLang, e.target.value)} maxLength={1500} spellCheck={false}
                placeholder={t('settings.whatsapp.wordingPh')} className="font-mono text-[12.5px] leading-relaxed" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setTpl(tplLang, DEFAULT_TEMPLATE[tplLang])}>{t('settings.whatsapp.startFromDefault')}</Button>
                <Button type="button" size="sm" variant="ghost" disabled={!custom.trim()} onClick={() => setTpl(tplLang, '')}><RotateCcw />{t('settings.whatsapp.reset')}</Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t('settings.whatsapp.placeholders')}</p>
              <div className="flex flex-wrap gap-1.5">
                {PLACEHOLDERS.map((k) => (
                  <button key={k} type="button" onClick={() => insert(k)} title={t(`settings.whatsapp.ph.${k}`)}
                    className="rounded-md border bg-card px-2 py-1 font-mono text-[11.5px] text-primary transition hover:bg-primary/10">{`{${k}}`}</button>
                ))}
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{t('settings.whatsapp.placeholderNote')}</p>
            </div>
          </div>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><WhatsAppIcon className="text-[#25D366]" />{t('settings.whatsapp.previewTitle')}</span>} description={t('settings.whatsapp.previewText')}>
          <div className="rounded-xl bg-[#efeae2] p-3 dark:bg-[#0b141a] sm:p-4" style={{ backgroundImage: 'radial-gradient(hsl(0 0% 0% / .04) 1px, transparent 1px)', backgroundSize: '14px 14px' }}>
            <div className="ml-auto max-w-[92%] sm:max-w-[85%]"><WaBubble text={previewText} /></div>
          </div>
          {!custom.trim() && <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] text-muted-foreground"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t('settings.whatsapp.defaultNote')}</p>}
        </Panel>

        <div className="flex justify-end">
          <Button type="submit" loading={m.loading} className="max-sm:w-full">{t('common:actions.saveChanges')}</Button>
        </div>
      </div>
    </form>
  )
}
