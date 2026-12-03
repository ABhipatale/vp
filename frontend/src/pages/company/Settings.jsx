import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MessageCircle, Building2, CalendarDays, Check, Clock, CreditCard, FolderKanban, ImagePlus, Pencil, Plus, ScrollText, ShieldCheck, SlidersHorizontal, Trash2, UserPlus, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { ago, cn, fmtDate, fmtDateTime, money } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { DropdownMenuItem } from '@/components/ui/dropdown'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Avatar, EmptyState, ErrorState, Skeleton, Switch } from '@/components/ui/misc'
import { PageHeader, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MobileRow, RowMenu, invalidateLookups, pageMeta } from './components/finance/shared'
import WhatsAppSettings from './components/finance/WhatsAppSettings'

const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Kathmandu', 'Asia/Dhaka', 'Europe/London', 'America/New_York', 'UTC']
const CURRENCIES = ['INR', 'USD', 'AED', 'EUR', 'GBP', 'SGD', 'NPR', 'BDT']

/* ---------------- Company profile ---------------- */
function ProfileTab({ data, onSaved }) {
  const { t } = useTranslation('finance')
  const { refresh } = useAuth()
  const c = data.company
  const [form, setForm] = useState({ name: c.name || '', email: c.email || '', phone: c.phone || '', address: c.address || '', gst_number: c.gst_number || '', timezone: c.timezone, currency: c.currency })
  const [logo, setLogo] = useState(null)
  const m = useMutation()
  const sub = c.current_subscription

  const save = async (e) => {
    e.preventDefault()
    const fd = new FormData()
    Object.entries(form).forEach(([k, v]) => v !== '' && fd.append(k, v))
    if (logo) fd.append('logo', logo)
    const res = await m.run('post', '/company/settings', fd, { success: t('settings.profile.saved') })
    setLogo(null)
    onSaved(res)
    refresh().catch(() => {})
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Panel className="xl:col-span-2" title={t('settings.profile.title')} description={t('settings.profile.description')}>
        <form onSubmit={save} className="space-y-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted">
              {logo || data.logo_url ? <img src={logo ? URL.createObjectURL(logo) : data.logo_url} alt="" className="h-full w-full object-contain" /> : <Building2 className="h-6 w-6 text-muted-foreground" />}
            </div>
            <div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-[13px] font-medium shadow-sm transition hover:bg-accent">
                <ImagePlus className="h-4 w-4" />{t('settings.profile.uploadLogo')}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setLogo(e.target.files?.[0] || null)} />
              </label>
              <p className="mt-1.5 text-xs text-muted-foreground">{m.errors.logo || t('settings.profile.logoHint')}</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.profile.name')} required error={m.errors.name} className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={t('common:common.email')} error={m.errors.email}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label={t('common:common.phone')} error={m.errors.phone}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label={t('common:common.address')} error={m.errors.address} className="sm:col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            <Field label={t('settings.profile.gst')} error={m.errors.gst_number}><Input value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value })} /></Field>
            <Field label={t('settings.profile.timezone')} required error={m.errors.timezone} hint={t('settings.profile.timezoneHint')}>
              <Select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
                {[...new Set([form.timezone, ...TIMEZONES])].map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label={t('settings.profile.currency')} required error={m.errors.currency}>
              <Select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                {[...new Set([form.currency, ...CURRENCIES])].map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
          </div>
          <Button type="submit" className="w-full sm:w-auto" loading={m.loading}>{t('settings.profile.save')}</Button>
        </form>
      </Panel>

      <Panel title={<span className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-primary" />{t('settings.sub.title')}</span>} description={t('settings.sub.description')}>
        {sub ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-foreground p-4 text-background">
              <div className="flex items-center justify-between">
                <p className="text-lg font-semibold">{sub.plan?.name}</p>
                <span className="rounded-md bg-background/15 px-2 py-0.5 text-[11px] font-medium">{t(`common:status.${sub.status}`)}</span>
              </div>
              <p className="mt-1 text-2xl font-semibold tabular">{money(sub.amount)}<span className="text-sm font-normal opacity-80"> / {sub.billing_cycle === 'yearly' ? t('settings.sub.year') : t('settings.sub.month')}</span></p>
              <p className="mt-2 text-xs opacity-80">{t('settings.sub.renews', { date: fmtDate(sub.ends_at) })}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center text-[13px]">
              <div className="rounded-lg border p-2.5"><p className="font-semibold">{sub.plan?.max_employees ?? '∞'}</p><p className="text-[11px] text-muted-foreground">{t('settings.sub.employees')}</p></div>
              <div className="rounded-lg border p-2.5"><p className="font-semibold">{sub.plan?.max_sites ?? '∞'}</p><p className="text-[11px] text-muted-foreground">{t('settings.sub.sites')}</p></div>
            </div>
            <ul className="space-y-1.5">
              {(sub.plan?.features || []).map((f) => <li key={f} className="flex items-center gap-2 text-[13px]"><Check className="h-3.5 w-3.5 text-success" />{f}</li>)}
            </ul>
          </div>
        ) : <EmptyState icon={CreditCard} title={t('settings.sub.none')} />}
      </Panel>
    </div>
  )
}

/* ---------------- Attendance & payroll rules ---------------- */
function Row({ title, desc, children }) {
  return (
    <div className="flex flex-col gap-3 border-b py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-md"><p className="text-sm font-medium">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{desc}</p></div>
      <div className="sm:w-64">{children}</div>
    </div>
  )
}

function RulesTab({ data, onSaved }) {
  const { t } = useTranslation('finance')
  const days = t('settings.rules.days', { returnObjects: true })
  const c = data.company
  const [s, setS] = useState(data.settings)
  const m = useMutation()
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }))
  const toggleDay = (d) => set('weekly_off', s.weekly_off.includes(d) ? s.weekly_off.filter((x) => x !== d) : [...s.weekly_off, d].sort())

  const save = async (e) => {
    e.preventDefault()
    const settings = {
      ...s,
      working_days_per_month: Number(s.working_days_per_month), max_gps_accuracy_m: Number(s.max_gps_accuracy_m),
      tracking_interval_minutes: Number(s.tracking_interval_minutes), overtime_multiplier: Number(s.overtime_multiplier),
      max_advance_deduction_percent: Number(s.max_advance_deduction_percent),
    }
    const res = await m.run('post', '/company/settings', { name: c.name, timezone: c.timezone, currency: c.currency, email: c.email, phone: c.phone, address: c.address, gst_number: c.gst_number, settings }, { success: t('settings.rules.saved') })
    onSaved(res)
  }
  const err = (k) => m.errors[`settings.${k}`]


  return (
    <form onSubmit={save} className="grid gap-6 xl:grid-cols-2">
      <Panel title={t('settings.rules.gpsTitle')} description={t('settings.rules.gpsText')} bodyClassName="py-0">
        <Row title={t('settings.rules.geofence')} desc={t('settings.rules.geofenceText')}>
          <Select value={s.geofence_mode} onChange={(e) => set('geofence_mode', e.target.value)}>
            <option value="flag">{t('settings.rules.flag')}</option><option value="strict">{t('settings.rules.strict')}</option>
          </Select>
        </Row>
        <Row title={t('settings.rules.approval')} desc={t('settings.rules.approvalText')}>
          <div className="flex items-center gap-3">
            <Switch checked={!!s.punch_requires_approval} onCheckedChange={(v) => set('punch_requires_approval', v)} />
            <span className="text-[13px] text-muted-foreground">{s.punch_requires_approval ? t('settings.rules.approvalOn') : t('settings.rules.approvalOff')}</span>
          </div>
        </Row>
        <Row title={t('settings.rules.accuracy')} desc={t('settings.rules.accuracyText')}>
          <Field error={err('max_gps_accuracy_m')}><Input type="number" min="0" max="5000" value={s.max_gps_accuracy_m} onChange={(e) => set('max_gps_accuracy_m', e.target.value)} /></Field>
        </Row>
        <Row title={t('settings.rules.tracking')} desc={t('settings.rules.trackingText')}>
          <div className="flex items-center gap-3">
            <Switch checked={!!s.location_tracking_enabled} onCheckedChange={(v) => set('location_tracking_enabled', v)} />
            <Select value={s.tracking_interval_minutes} disabled={!s.location_tracking_enabled} onChange={(e) => set('tracking_interval_minutes', e.target.value)} className="flex-1">
              {[5, 10, 15, 30, 60].map((n) => <option key={n} value={n}>{t('settings.rules.every', { n })}</option>)}
            </Select>
          </div>
        </Row>
        <Row title={t('settings.rules.weeklyOff')} desc={t('settings.rules.weeklyOffText')}>
          <div className="flex flex-wrap gap-1">
            {days.map((d, i) => (
              <button type="button" key={i} onClick={() => toggleDay(i)} aria-pressed={s.weekly_off.includes(i)}
                className={cn('h-9 min-w-9 rounded-lg border px-1.5 text-xs font-medium transition', s.weekly_off.includes(i) ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}>{d}</button>
            ))}
          </div>
        </Row>
      </Panel>

      <Panel title={t('settings.rules.payrollTitle')} description={t('settings.rules.payrollText')} bodyClassName="py-0">
        <Row title={t('settings.rules.workingDays')} desc={t('settings.rules.workingDaysText')}>
          <Field error={err('working_days_per_month')}><Input type="number" min="1" max="31" value={s.working_days_per_month} onChange={(e) => set('working_days_per_month', e.target.value)} /></Field>
        </Row>
        <Row title={t('settings.rules.otMultiplier')} desc={t('settings.rules.otMultiplierText')}>
          <Field error={err('overtime_multiplier')}><Input type="number" step="0.1" min="1" max="5" value={s.overtime_multiplier} onChange={(e) => set('overtime_multiplier', e.target.value)} /></Field>
        </Row>
        <Row title={t('settings.rules.payHolidays')} desc={t('settings.rules.payHolidaysText')}>
          <Switch checked={!!s.pay_holidays} onCheckedChange={(v) => set('pay_holidays', v)} />
        </Row>
        <Row title={t('settings.rules.maxAdvance')} desc={t('settings.rules.maxAdvanceText')}>
          <Field error={err('max_advance_deduction_percent')}><div className="relative"><Input type="number" min="0" max="100" value={s.max_advance_deduction_percent} onChange={(e) => set('max_advance_deduction_percent', e.target.value)} className="pr-8" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span></div></Field>
        </Row>
      </Panel>
      <div className="xl:col-span-2"><Button type="submit" className="w-full sm:w-auto" loading={m.loading}>{t('settings.rules.save')}</Button></div>
    </form>
  )
}

/* ---------------- Shifts ---------------- */
const SHIFT_EMPTY = { name: '', start_time: '09:00', end_time: '18:00', grace_minutes: 15, half_day_minutes: 240, full_day_minutes: 480, is_default: false }
const hrs = (m) => `${(m / 60).toFixed(m % 60 ? 1 : 0)} h`

function ShiftsTab() {
  const { t } = useTranslation('finance')
  const { data, loading, error, refetch } = useApi('/company/shifts')
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const save = async () => {
    const body = { ...form, start_time: form.start_time.slice(0, 5), end_time: form.end_time.slice(0, 5) }
    delete body.overtime_after_minutes // overtime is added manually per day, not derived from the shift
    ;['grace_minutes', 'half_day_minutes', 'full_day_minutes'].forEach((k) => (body[k] = Number(body[k])))
    if (form.id) await m.run('put', `/company/shifts/${form.id}`, body, { success: t('settings.shifts.updated') })
    else await m.run('post', '/company/shifts', body, { success: t('settings.shifts.created') })
    setForm(null); invalidateLookups(); refetch({ silent: true })
  }
  const remove = async () => { try { await m.run('delete', `/company/shifts/${del.id}`, null, { success: t('settings.shifts.deleted') }) } finally { setDel(null) } invalidateLookups(); refetch({ silent: true }) }
  const numField = (k, label, hint) => <Field label={label} hint={hint} error={m.errors[k]}><Input type="number" min="0" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required /></Field>

  const columns = [
    { key: 'name', header: t('settings.shifts.shift'), render: (s) => <span className="flex items-center gap-2 font-medium">{s.name}{s.is_default && <Badge tone="primary">{t('settings.shifts.default')}</Badge>}</span> },
    { key: 'time', header: t('settings.shifts.timing'), render: (s) => <span className="tabular">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</span> },
    { key: 'grace', header: t('settings.shifts.grace'), align: 'right', render: (s) => t('settings.shifts.min', { n: s.grace_minutes }) },
    { key: 'half', header: t('settings.shifts.halfDay'), align: 'right', render: (s) => hrs(s.half_day_minutes) },
    { key: 'full', header: t('settings.shifts.fullDay'), align: 'right', render: (s) => hrs(s.full_day_minutes) },
    { key: 'a', header: '', render: (s) => (
      <RowMenu>
        <DropdownMenuItem onSelect={() => setForm({ ...s })}><Pencil />{t('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => setDel(s)}><Trash2 />{t('common:actions.delete')}</DropdownMenuItem>
      </RowMenu>
    ) },
  ]
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
        <div><p className="text-[15px] font-semibold">{t('settings.shifts.title')}</p><p className="text-xs text-muted-foreground">{t('settings.shifts.text')}</p></div>
        <Button size="sm" className="shrink-0" onClick={() => setForm({ ...SHIFT_EMPTY })}><Plus />{t('settings.shifts.add')}</Button>
      </div>
      <DataTable columns={columns} rows={data} loading={loading} error={error} onRetry={refetch}
        renderMobile={(s) => <MobileRow left={<span className="flex items-center gap-2">{s.name}{s.is_default && <Badge tone="primary">{t('settings.shifts.default')}</Badge>}</span>} leftSub={t('settings.shifts.mobileSub', { grace: s.grace_minutes, half: hrs(s.half_day_minutes), full: hrs(s.full_day_minutes) })} right={`${s.start_time.slice(0, 5)} – ${s.end_time.slice(0, 5)}`} trail={columns[columns.length - 1].render(s)} />}
        empty={<EmptyState icon={Clock} title={t('settings.shifts.empty')} description={t('settings.shifts.emptyText')} />} />
      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? t('settings.shifts.edit') : t('settings.shifts.add')} onSubmit={save} loading={m.loading}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common:common.name')} required error={m.errors.name} className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={t('settings.shifts.start')} required error={m.errors.start_time}><Input type="time" value={form.start_time.slice(0, 5)} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required /></Field>
            <Field label={t('settings.shifts.end')} required error={m.errors.end_time}><Input type="time" value={form.end_time.slice(0, 5)} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required /></Field>
            {numField('grace_minutes', t('settings.shifts.graceField'), t('settings.shifts.graceHint'))}
            {numField('half_day_minutes', t('settings.shifts.halfField'))}
            {numField('full_day_minutes', t('settings.shifts.fullField'))}
            <label className="flex items-center gap-3 sm:col-span-2"><Switch checked={!!form.is_default} onCheckedChange={(v) => setForm({ ...form, is_default: v })} /><span className="text-sm">{t('settings.shifts.defaultField')}</span></label>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={t('settings.shifts.confirmDelete', { name: del?.name })} description={t('settings.shifts.confirmDeleteText')} confirmLabel={t('common:actions.delete')} loading={m.loading} onConfirm={remove} />
    </Card>
  )
}

/* ---------------- Holidays ---------------- */
function HolidaysTab() {
  const { t } = useTranslation('finance')
  const [year, setYear] = useState(new Date().getFullYear())
  const { data, loading, error, refetch } = useApi('/company/holidays', { params: { year } })
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const save = async () => { await m.run('post', '/company/holidays', form, { success: t('settings.holidays.added') }); setForm(null); refetch({ silent: true }) }
  const remove = async () => { try { await m.run('delete', `/company/holidays/${del.id}`, null, { success: t('settings.holidays.removed') }) } finally { setDel(null) } refetch({ silent: true }) }
  const columns = [
    { key: 'date', header: t('common:common.date'), render: (h) => <div><p className="font-medium">{fmtDate(h.date, 'dd MMM yyyy')}</p><p className="text-[11px] text-muted-foreground">{fmtDate(h.date, 'EEEE')}</p></div> },
    { key: 'name', header: t('settings.holidays.holiday'), render: (h) => h.name },
    { key: 'paid', header: t('common:common.type'), render: (h) => <Badge tone={h.is_paid ? 'success' : 'neutral'}>{h.is_paid ? t('settings.holidays.paid') : t('settings.holidays.unpaid')}</Badge> },
    { key: 'a', header: '', align: 'right', render: (h) => <Button variant="ghost" size="icon-sm" onClick={() => setDel(h)} aria-label={t('common:actions.delete')}><Trash2 className="text-destructive" /></Button> },
  ]
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
        <div><p className="text-[15px] font-semibold">{t('settings.holidays.title')}</p><p className="text-xs text-muted-foreground">{t('settings.holidays.count', { count: data?.length ?? 0, year })}</p></div>
        <div className="flex items-center gap-2">
          <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28">
            {[-1, 0, 1].map((d) => { const y = new Date().getFullYear() + d; return <option key={y} value={y}>{y}</option> })}
          </Select>
          <Button size="sm" onClick={() => setForm({ date: '', name: '', is_paid: true })}><Plus />{t('settings.holidays.add')}</Button>
        </div>
      </div>
      <DataTable columns={columns} rows={data} loading={loading} error={error} onRetry={refetch}
        renderMobile={(h) => <MobileRow left={h.name} leftSub={fmtDate(h.date, 'EEE, dd MMM yyyy')} right={<Badge tone={h.is_paid ? 'success' : 'neutral'}>{h.is_paid ? t('settings.holidays.paid') : t('settings.holidays.unpaid')}</Badge>} trail={columns[columns.length - 1].render(h)} />}
        empty={<EmptyState icon={CalendarDays} title={t('settings.holidays.empty', { year })} />} />
      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={t('settings.holidays.add')} size="sm" onSubmit={save} loading={m.loading} submitLabel={t('settings.holidays.add')}>
        {form && (
          <div className="space-y-4">
            <Field label={t('common:common.date')} required error={m.errors.date}><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
            <Field label={t('common:common.name')} required error={m.errors.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('settings.holidays.namePh')} required /></Field>
            <label className="flex items-center gap-3"><Switch checked={form.is_paid} onCheckedChange={(v) => setForm({ ...form, is_paid: v })} /><span className="text-sm">{t('settings.holidays.paidField')}</span></label>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={t('settings.holidays.confirmRemove', { name: del?.name })} confirmLabel={t('common:actions.remove')} loading={m.loading} onConfirm={remove} />
    </Card>
  )
}

/* ---------------- Projects ---------------- */
const PROJECT_EMPTY = { name: '', client_name: '', description: '', contract_value: '', status: 'active' }
function ProjectsTab() {
  const { t } = useTranslation('finance')
  const { data, loading, error, refetch } = useApi('/company/projects')
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const save = async () => {
    const body = { ...form, contract_value: form.contract_value === '' ? 0 : Number(form.contract_value) }
    if (form.id) await m.run('put', `/company/projects/${form.id}`, body, { success: t('settings.projects.updated') })
    else await m.run('post', '/company/projects', body, { success: t('settings.projects.created') })
    setForm(null); invalidateLookups(); refetch({ silent: true })
  }
  const remove = async () => { try { await m.run('delete', `/company/projects/${del.id}`, null, { success: t('settings.projects.archived') }) } finally { setDel(null) } invalidateLookups(); refetch({ silent: true }) }
  const columns = [
    { key: 'name', header: t('settings.projects.project'), render: (p) => <div><p className="font-medium">{p.name}</p><p className="max-w-[280px] truncate text-[11px] text-muted-foreground">{p.description || p.client_name || '—'}</p></div> },
    { key: 'client', header: t('settings.projects.client'), render: (p) => p.client_name || '—' },
    { key: 'sites', header: t('settings.sub.sites'), align: 'right', render: (p) => p.sites_count },
    { key: 'value', header: t('settings.projects.contract'), align: 'right', render: (p) => money(p.contract_value) },
    { key: 'status', header: t('common:common.status'), render: (p) => <StatusBadge status={p.status} /> },
    { key: 'a', header: '', render: (p) => (
      <RowMenu>
        <DropdownMenuItem onSelect={() => setForm({ ...PROJECT_EMPTY, ...p, client_name: p.client_name || '', description: p.description || '' })}><Pencil />{t('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => setDel(p)}><Trash2 />{t('settings.projects.archive')}</DropdownMenuItem>
      </RowMenu>
    ) },
  ]
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
        <div><p className="text-[15px] font-semibold">{t('settings.projects.title')}</p><p className="text-xs text-muted-foreground">{t('settings.projects.text')}</p></div>
        <Button size="sm" className="shrink-0" onClick={() => setForm({ ...PROJECT_EMPTY })}><Plus />{t('settings.projects.new')}</Button>
      </div>
      <DataTable columns={columns} rows={data} loading={loading} error={error} onRetry={refetch}
        renderMobile={(p) => <MobileRow left={p.name} leftSub={`${p.client_name || '—'} · ${t('settings.projects.sitesCount', { count: p.sites_count })}`} right={money(p.contract_value, { compact: true })} rightSub={<StatusBadge status={p.status} />} trail={columns[columns.length - 1].render(p)} />}
        empty={<EmptyState icon={FolderKanban} title={t('settings.projects.empty')} />} />
      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? t('settings.projects.edit') : t('settings.projects.new')} onSubmit={save} loading={m.loading}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.projects.name')} required error={m.errors.name} className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={t('settings.projects.client')} error={m.errors.client_name}><Input value={form.client_name} onChange={(e) => setForm({ ...form, client_name: e.target.value })} /></Field>
            <Field label={t('settings.projects.contract')} error={m.errors.contract_value}><Input type="number" min="0" step="0.01" value={form.contract_value} onChange={(e) => setForm({ ...form, contract_value: e.target.value })} /></Field>
            <Field label={t('common:common.status')} required error={m.errors.status}>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {['planning', 'active', 'on_hold', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.description')} error={m.errors.description} className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={t('settings.projects.confirmArchive', { name: del?.name })} description={t('settings.projects.confirmArchiveText')} confirmLabel={t('settings.projects.archive')} loading={m.loading} onConfirm={remove} />
    </Card>
  )
}

/* ---------------- Admin users ---------------- */
function AdminsTab({ admins, onChanged }) {
  const { t } = useTranslation('finance')
  const { user } = useAuth()
  const [form, setForm] = useState(null)
  const m = useMutation()
  const add = async () => { await m.run('post', '/company/admins', form, { success: t('settings.admins.added') }); setForm(null); onChanged() }
  const toggle = async (a) => { await m.run('post', `/company/admins/${a.id}/toggle`, {}, { success: a.is_active ? t('settings.admins.disabled') : t('settings.admins.enabled') }); onChanged() }
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
        <div><p className="text-[15px] font-semibold">{t('settings.admins.title')}</p><p className="text-xs text-muted-foreground">{t('settings.admins.text')}</p></div>
        <Button size="sm" className="shrink-0" onClick={() => setForm({ name: '', email: '', password: '' })}><UserPlus />{t('settings.admins.add')}</Button>
      </div>
      <ul className="divide-y">
        {admins.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <Avatar name={a.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{a.name}{a.id === user?.id && <span className="ml-1.5 text-xs text-muted-foreground">({t('settings.admins.you')})</span>}</p>
              <p className="truncate text-xs text-muted-foreground">{a.email} · {t('settings.admins.lastLogin', { when: a.last_login_at ? ago(a.last_login_at) : t('settings.admins.never') })}</p>
            </div>
            <StatusBadge status={a.is_active ? 'active' : 'inactive'} className="max-sm:hidden" />
            {a.id !== user?.id && <Switch checked={a.is_active} onCheckedChange={() => toggle(a)} disabled={m.loading} aria-label={t('settings.admins.toggle')} />}
          </li>
        ))}
      </ul>
      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={t('settings.admins.addTitle')} size="sm" onSubmit={add} loading={m.loading} submitLabel={t('settings.admins.add')}>
        {form && (
          <div className="space-y-4">
            <Field label={t('common:common.name')} required error={m.errors.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={t('common:common.email')} required error={m.errors.email}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <Field label={t('settings.admins.tempPassword')} required error={m.errors.password} hint={t('settings.admins.passwordHint')}><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></Field>
          </div>
        )}
      </FormDialog>
    </Card>
  )
}

/* ---------------- Audit log ---------------- */
function AuditTab() {
  const { t } = useTranslation('finance')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState('')
  const { data, loading, error, refetch } = useApi('/company/audit-logs', { params: { page, action: action || undefined } })
  const summary = (l) => {
    const v = l.new_values || {}
    const keys = Object.keys(v).slice(0, 3)
    return keys.length ? keys.map((k) => `${k}: ${typeof v[k] === 'object' ? JSON.stringify(v[k]) : v[k]}`).join(' · ') : ''
  }
  const columns = [
    { key: 'when', header: t('settings.audit.when'), render: (l) => <div><p>{fmtDateTime(l.created_at)}</p><p className="text-[11px] text-muted-foreground">{ago(l.created_at)}</p></div> },
    { key: 'user', header: t('settings.audit.user'), render: (l) => l.user?.name || <span className="text-muted-foreground">{t('settings.audit.system')}</span> },
    { key: 'action', header: t('settings.audit.action'), render: (l) => <Badge tone={l.action.includes('delete') || l.action.includes('reject') ? 'danger' : l.action.includes('create') || l.action.includes('approve') ? 'success' : 'neutral'}>{l.action}</Badge> },
    { key: 'subject', header: t('settings.audit.record'), render: (l) => (l.auditable_type ? `${l.auditable_type} #${l.auditable_id}` : '—') },
    { key: 'details', header: t('settings.audit.details'), render: (l) => <span className="block max-w-[320px] truncate font-mono text-[11px] text-muted-foreground" title={summary(l)}>{summary(l) || '—'}</span> },
    { key: 'ip', header: 'IP', render: (l) => <span className="font-mono text-xs">{l.ip_address || '—'}</span> },
  ]
  return (
    <Card>
      <Toolbar>
        <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} placeholder={t('settings.audit.all')} className="sm:w-56">
          {['attendance', 'employee', 'payroll', 'advance', 'expense', 'client_payment', 'site', 'leave', 'company', 'auth'].map((a) => <option key={a} value={a}>{t(`settings.audit.modules.${a}`)}</option>)}
        </Select>
        <p className="text-xs text-muted-foreground sm:ml-auto">{t('settings.audit.text')}</p>
      </Toolbar>
      <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={pageMeta(data)} onPage={setPage}
        renderMobile={(l) => <MobileRow left={<span className="font-mono text-[12.5px]">{l.action}</span>} leftSub={`${l.user?.name || t('settings.audit.system')} · ${ago(l.created_at)}`} right={<span className="text-[12px] text-muted-foreground">{l.auditable_type ? `${l.auditable_type} #${l.auditable_id}` : ''}</span>} />}
        empty={<EmptyState icon={ScrollText} title={t('settings.audit.empty')} />} />
    </Card>
  )
}

export default function Settings() {
  const { t } = useTranslation('finance')
  const { data, loading, error, refetch, setData } = useApi('/company/settings')
  const [params, setParams] = useSearchParams()
  const TABS = ['profile', 'rules', 'whatsapp', 'shifts', 'holidays', 'projects', 'admins', 'audit']
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'profile'
  const setTab = (v) => setParams(v === 'profile' ? {} : { tab: v }, { replace: true })
  useEffect(() => { invalidateLookups() }, [])

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="profile"><Building2 />{t('settings.tabs.profile')}</TabsTrigger>
          <TabsTrigger value="rules"><SlidersHorizontal />{t('settings.tabs.rules')}</TabsTrigger>
          <TabsTrigger value="whatsapp"><MessageCircle />{t('settings.tabs.whatsapp')}</TabsTrigger>
          <TabsTrigger value="shifts"><Clock />{t('settings.tabs.shifts')}</TabsTrigger>
          <TabsTrigger value="holidays"><CalendarDays />{t('settings.tabs.holidays')}</TabsTrigger>
          <TabsTrigger value="projects"><FolderKanban />{t('settings.tabs.projects')}</TabsTrigger>
          <TabsTrigger value="admins"><Users />{t('settings.tabs.admins')}</TabsTrigger>
          <TabsTrigger value="audit"><ShieldCheck />{t('settings.tabs.audit')}</TabsTrigger>
        </TabsList>
        {loading && !data ? (
          <div className="mt-4 grid gap-6 xl:grid-cols-3"><Skeleton className="h-96 xl:col-span-2" /><Skeleton className="h-96" /></div>
        ) : data && (
          <>
            <TabsContent value="profile"><ProfileTab key={data.company.updated_at} data={data} onSaved={setData} /></TabsContent>
            <TabsContent value="rules"><RulesTab key={data.company.updated_at} data={data} onSaved={setData} /></TabsContent>
            <TabsContent value="whatsapp"><WhatsAppSettings key={`${data.company.updated_at}-${data.whatsapp_token_set}`} data={data} onSaved={setData} /></TabsContent>
            <TabsContent value="shifts"><ShiftsTab /></TabsContent>
            <TabsContent value="holidays"><HolidaysTab /></TabsContent>
            <TabsContent value="projects"><ProjectsTab /></TabsContent>
            <TabsContent value="admins"><AdminsTab admins={data.admins} onChanged={() => refetch({ silent: true })} /></TabsContent>
            <TabsContent value="audit"><AuditTab /></TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
