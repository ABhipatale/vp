import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  ArrowLeft, CalendarCheck2, CalendarPlus, CalendarX2, Clock, HandCoins, IndianRupee, KeyRound, MapPinned, Pencil, Timer, TrendingUp, Wallet,
} from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, ago, fmtDate, fmtTime, minutesToHM, money, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { Avatar, EmptyState, ErrorState, KV, Skeleton, Switch } from '@/components/ui/misc'
import { PageHeader, StatCard } from '@/components/ui/page'
import Tiles from './components/workforce/Tiles'
import { DataTable } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import EmployeeFormDialog from './components/workforce/EmployeeFormDialog'
import { AttendanceDetailDialog, AttendanceFormDialog, FenceBadge } from './components/workforce/AttendanceDialogs'
import { useLookups } from './components/workforce/useLookups'
import { wageLabel } from './components/workforce/wage'

function SalaryDialog({ open, onOpenChange, employee, onSaved }) {
  const { t } = useTranslation('workforce')
  const cur = employee?.salary
  const [f, setF] = useState({})
  const m = useMutation()
  useEffect(() => {
    if (open) {
      m.setErrors({})
      setF({
        wage_type: cur?.wage_type || 'daily', daily_rate: cur?.daily_rate || '', monthly_salary: cur?.monthly_salary || '',
        overtime_rate_per_hour: cur?.overtime_rate_per_hour || '', paid_leaves_per_month: cur?.paid_leaves_per_month ?? 0, effective_from: today(),
        recalc: true, recalculate_from: today(),
      })
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  // keep the recalculation date in step with the effective date until the admin changes it separately
  const setEffective = (e) => setF((p) => ({ ...p, effective_from: e.target.value, recalculate_from: p.recalculate_from === p.effective_from ? e.target.value : p.recalculate_from }))
  const submit = async () => {
    const { recalc, recalculate_from, ...rest } = f
    const res = await m.run('post', `/company/employees/${employee.id}/salary`, {
      ...rest,
      daily_rate: f.wage_type === 'daily' ? f.daily_rate : null,
      monthly_salary: f.wage_type === 'monthly' ? f.monthly_salary : null,
      overtime_rate_per_hour: f.overtime_rate_per_hour || 0,
      recalculate_from: recalc ? recalculate_from : null,
    }, { silent: false })
    const r = res.recalculation
    if (recalc && r) {
      const change = Number(r.amount_change || 0)
      toast.success(t('salary.updatedRecalc', { days: r.days_updated, amount: `${change >= 0 ? '+' : '−'}${money(Math.abs(change))}` }))
    } else toast.success(t('salary.updated'))
    onOpenChange(false)
    onSaved?.()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('salary.change')} description={t('salary.changeText')} loading={m.loading} onSubmit={submit} submitLabel={t('salary.save')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('form.wageType')} required>
          <Select value={f.wage_type} onChange={set('wage_type')}><option value="daily">{t('form.dailyWage')}</option><option value="monthly">{t('form.monthlySalary')}</option></Select>
        </Field>
        {f.wage_type === 'daily'
          ? <Field label={t('form.dailyRate')} required error={m.errors.daily_rate}><Input type="number" min="0" step="0.01" value={f.daily_rate} onChange={set('daily_rate')} required /></Field>
          : <Field label={t('form.monthlySalary')} required error={m.errors.monthly_salary}><Input type="number" min="0" step="0.01" value={f.monthly_salary} onChange={set('monthly_salary')} required /></Field>}
        <Field label={t('form.otRate')} hint={t('form.otRateHint')} error={m.errors.overtime_rate_per_hour}><Input type="number" min="0" step="0.01" value={f.overtime_rate_per_hour} onChange={set('overtime_rate_per_hour')} /></Field>
        <Field label={t('form.paidLeaves')} error={m.errors.paid_leaves_per_month}><Input type="number" min="0" max="31" value={f.paid_leaves_per_month} onChange={set('paid_leaves_per_month')} /></Field>
        <Field label={t('salary.effectiveFrom')} required error={m.errors.effective_from} className="sm:col-span-2"><Input type="date" value={f.effective_from} onChange={setEffective} required /></Field>
        <div className="rounded-xl border bg-primary/[0.04] p-3 sm:col-span-2">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={!!f.recalc} onChange={(e) => setF((p) => ({ ...p, recalc: e.target.checked }))} />
            <span>
              <span className="block text-[13.5px] font-semibold">{t('salary.recalcTitle')}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{t('salary.recalcText')}</span>
            </span>
          </label>
          {f.recalc && (
            <Field label={t('salary.recalcFrom')} error={m.errors.recalculate_from} className="mt-3">
              <Input type="date" value={f.recalculate_from} onChange={set('recalculate_from')} required />
            </Field>
          )}
        </div>
      </div>
    </FormDialog>
  )
}

function AssignDialog({ open, onOpenChange, employee, onSaved }) {
  const { t } = useTranslation('workforce')
  const { sites } = useLookups()
  const [f, setF] = useState({ site_id: '', assigned_from: today() })
  const m = useMutation()
  useEffect(() => { if (open) setF({ site_id: employee?.active_assignment?.site_id || '', assigned_from: today() }) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    await m.run('post', `/company/employees/${employee.id}/assign`, f, { success: t('assign.updated') })
    onOpenChange(false)
    onSaved?.()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="sm" title={t('assign.title')} description={t('assign.text')} loading={m.loading} onSubmit={submit} submitLabel={t('assign.submit')}>
      <div className="space-y-3">
        <Field label={t('common:common.site')} required error={m.errors.site_id}>
          <Select value={f.site_id} onChange={(e) => setF({ ...f, site_id: e.target.value })} placeholder={t('form.selectSite')} required>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status !== 'active' ? ` (${t(`common:status.${s.status}`)})` : ''}</option>)}
          </Select>
        </Field>
        <Field label={t('assign.from')} error={m.errors.assigned_from}><Input type="date" value={f.assigned_from} onChange={(e) => setF({ ...f, assigned_from: e.target.value })} /></Field>
      </div>
    </FormDialog>
  )
}

function AccountPanel({ employee, onSaved }) {
  const { t } = useTranslation('workforce')
  const user = employee.user
  const [f, setF] = useState({ email: user?.email || employee.email || '', password: '', is_active: user ? user.is_active : true })
  const m = useMutation()
  const submit = async (e) => {
    e.preventDefault()
    await m.run('post', `/company/employees/${employee.id}/account`, f, { success: user ? t('login.updated') : t('login.created') })
    setF((p) => ({ ...p, password: '' }))
    onSaved?.()
  }
  return (
    <Panel title={t('login.title')} description={user ? t('login.lastLogin', { when: user.last_login_at ? ago(user.last_login_at) : '—' }) : t('login.none')}>
      <form onSubmit={submit} className="max-w-md space-y-4">
        <Field label={t('login.email')} required error={m.errors.email}><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
        <Field label={user ? t('login.newPassword') : t('login.password')} required error={m.errors.password} hint={t('login.passwordHint')}>
          <Input type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required autoComplete="new-password" />
        </Field>
        <label className="flex items-center justify-between rounded-lg border px-3 py-2.5">
          <span className="text-sm font-medium">{t('login.enabled')}</span>
          <Switch checked={f.is_active} onCheckedChange={(v) => setF({ ...f, is_active: v })} />
        </label>
        <Button type="submit" loading={m.loading}><KeyRound />{user ? t('login.reset') : t('login.create')}</Button>
      </form>
    </Panel>
  )
}

function AttendanceTab({ employeeId }) {
  const { t } = useTranslation('workforce')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState(null)
  const [edit, setEdit] = useState(null)
  const [manual, setManual] = useState(false)
  const { data, loading, error, refetch } = useApi('/company/attendance', { params: { employee_id: employeeId, page, per_page: 15 } })
  const columns = [
    { key: 'date', header: t('common:common.date'), render: (a) => <span className="font-medium">{fmtDate(a.date, 'EEE, dd MMM')}</span> },
    { key: 'site', header: t('common:common.site'), render: (a) => <span className="block max-w-[180px] truncate text-muted-foreground">{a.site?.name || '—'}</span> },
    { key: 'in', header: t('att.inOut'), render: (a) => a.punch_in_at ? <span className="tabular">{fmtTime(a.punch_in_at)} → {a.punch_out_at ? fmtTime(a.punch_out_at) : '…'}</span> : '—' },
    { key: 'worked', header: t('att.worked'), render: (a) => a.worked_minutes ? minutesToHM(a.worked_minutes) : '—' },
    { key: 'fence', header: t('att.geofence'), render: (a) => <FenceBadge within={a.punch_in_within_fence} distance={a.punch_in_distance_m} /> },
    { key: 'cost', header: t('att.earned'), align: 'right', render: (a) => money(a.labour_cost) },
    { key: 'status', header: t('common:common.status'), render: (a) => <div className="flex gap-1"><StatusBadge status={a.status} />{a.approval_status !== 'approved' && <StatusBadge status={a.approval_status} />}</div> },
  ]
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b p-4">
        <p className="text-sm font-semibold">{t('att.history')}</p>
        <Button size="sm" variant="outline" onClick={() => setManual(true)}><CalendarPlus />{t('att.manual')}</Button>
      </div>
      <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage} onRowClick={(a) => setDetail(a.id)}
        renderMobile={(a) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-medium">{fmtDate(a.date, 'EEE, dd MMM')}</p>
              <p className="text-xs text-muted-foreground tabular">{a.punch_in_at ? `${fmtTime(a.punch_in_at)} → ${a.punch_out_at ? fmtTime(a.punch_out_at) : '…'}` : '—'}{a.worked_minutes ? ` · ${minutesToHM(a.worked_minutes)}` : ''}</p>
              <p className="truncate text-xs text-muted-foreground">{a.site?.name}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <StatusBadge status={a.status} />
              {a.approval_status !== 'approved' && <StatusBadge status={a.approval_status} />}
              <span className="text-xs font-medium tabular">{money(a.labour_cost)}</span>
            </div>
          </div>
        )}
        empty={<EmptyState icon={CalendarCheck2} title={t('att.empty')} />} />
      <AttendanceDetailDialog id={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onChanged={refetch} onEdit={(a) => { setDetail(null); setEdit(a) }} />
      <AttendanceFormDialog open={!!edit} attendance={edit} onOpenChange={(v) => !v && setEdit(null)} onSaved={refetch} />
      <AttendanceFormDialog open={manual} onOpenChange={setManual} defaultEmployeeId={employeeId} onSaved={refetch} />
    </Card>
  )
}

function StatementTab({ employeeId }) {
  const { t } = useTranslation('workforce')
  const { data, loading, error, refetch } = useApi(`/company/employees/${employeeId}/statement`)
  if (error) return <ErrorState message={error} onRetry={refetch} />
  const s = data?.summary || {}
  const cards = [
    [t('statement.totalEarned'), s.total_earned, IndianRupee, 'primary'], [t('statement.advancesGiven'), s.total_advances, HandCoins, 'violet'],
    [t('statement.advancesOutstanding'), s.outstanding_advance, HandCoins, 'warning'], [t('statement.netPayable'), s.net_payable, Wallet, 'info'],
    [t('statement.totalPaid'), s.total_paid, TrendingUp, 'success'], [t('statement.salaryOutstanding'), s.salary_outstanding, Clock, s.salary_outstanding > 0 ? 'danger' : 'success'],
  ]
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(([label, v, Icon, tone]) => <StatCard key={label} label={label} value={money(v)} icon={Icon} tone={tone} loading={loading} />)}
      </div>
      <Card className="overflow-hidden">
        <div className="border-b p-4"><p className="text-sm font-semibold">{t('statement.title')}</p><p className="text-xs text-muted-foreground">{t('statement.text')}</p></div>
        <DataTable rowKey="_k" loading={loading} rows={data?.entries?.map((e, i) => ({ ...e, _k: i }))}
          empty={<EmptyState icon={Wallet} title={t('statement.empty')} description={t('statement.emptyText')} />}
          renderMobile={(e) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium">{fmtDate(e.date)} · <Badge tone={e.type === 'salary' ? 'info' : 'success'}>{t(`statement.${e.type}`)}</Badge></p>
                <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>
              </div>
              <div className="shrink-0 text-right text-[13px] tabular">
                <p className={e.credit ? 'text-success' : ''}>{e.credit ? `+${money(e.credit)}` : `−${money(e.debit)}`}</p>
                <p className="text-xs text-muted-foreground">{t('statement.balance')} {money(e.balance)}</p>
              </div>
            </div>
          )}
          columns={[
            { key: 'date', header: t('common:common.date'), render: (e) => fmtDate(e.date) },
            { key: 'type', header: t('common:common.type'), render: (e) => <Badge tone={e.type === 'salary' ? 'info' : 'success'}>{t(`statement.${e.type}`)}</Badge> },
            { key: 'description', header: t('common:common.description'), className: 'whitespace-normal min-w-[260px] text-muted-foreground' },
            { key: 'credit', header: t('statement.credit'), align: 'right', render: (e) => e.credit ? money(e.credit) : '—' },
            { key: 'debit', header: t('statement.debit'), align: 'right', render: (e) => e.debit ? money(e.debit) : '—' },
            { key: 'balance', header: t('statement.balance'), align: 'right', render: (e) => <span className="font-semibold">{money(e.balance)}</span> },
          ]} />
      </Card>
      <Card className="overflow-hidden">
        <div className="border-b p-4"><p className="text-sm font-semibold">{t('statement.advances')}</p></div>
        <DataTable loading={loading} rows={data?.advances} empty={<EmptyState icon={HandCoins} title={t('statement.noAdvances')} />}
          renderMobile={(a) => (
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[13px] font-medium tabular">{money(a.amount)}</p><p className="text-xs text-muted-foreground">{fmtDate(a.given_on)} · {t(`common:payment.${a.payment_method}`)}</p></div>
              <div className="flex flex-col items-end gap-1"><StatusBadge status={a.status} /><span className="text-xs text-muted-foreground tabular">{t('statement.balance')} {money(a.balance)}</span></div>
            </div>
          )}
          columns={[
            { key: 'given_on', header: t('common:common.date'), render: (a) => fmtDate(a.given_on) },
            { key: 'payment_method', header: t('common:common.method'), render: (a) => t(`common:payment.${a.payment_method}`) },
            { key: 'amount', header: t('common:common.amount'), align: 'right', render: (a) => money(a.amount) },
            { key: 'recovered_amount', header: t('statement.recovered'), align: 'right', render: (a) => money(a.recovered_amount) },
            { key: 'balance', header: t('statement.balance'), align: 'right', render: (a) => <span className="font-semibold">{money(a.balance)}</span> },
            { key: 'status', header: t('common:common.status'), render: (a) => <StatusBadge status={a.status} /> },
          ]} />
      </Card>
    </div>
  )
}

export default function EmployeeDetail() {
  const { t } = useTranslation('workforce')
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'overview'
  const { data, loading, error, refetch } = useApi(`/company/employees/${id}`)
  const [dialog, setDialog] = useState(null)

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />
  const e = data?.employee
  const s = data?.summary || {}

  return (
    <div className="animate-fade-in">
      <Button variant="ghost" size="sm" className="mb-3 -ml-2 text-muted-foreground" onClick={() => nav('/employees')}><ArrowLeft />{t('common:nav.employees')}</Button>

      {!e ? (
        <div className="mb-6 flex items-center gap-4"><Skeleton className="h-16 w-16 rounded-full" /><div className="space-y-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-64" /></div></div>
      ) : (
        <PageHeader
          title={<span className="flex min-w-0 items-center gap-3"><Avatar name={e.name} className="h-11 w-11 shrink-0 text-sm" /><span className="truncate">{e.name}</span></span>}
          description={<span className="flex flex-wrap items-center gap-2">{e.employee_code} · {e.designation || t('detail.noDesignation')}{e.department ? ` · ${e.department}` : ''} <StatusBadge status={e.status} /></span>}
          actions={<>
            <Button variant="outline" className="max-sm:flex-1" onClick={() => setDialog('assign')}><MapPinned />{t('detail.changeSite')}</Button>
            <Button variant="outline" className="max-sm:flex-1" onClick={() => setDialog('salary')}><Wallet />{t('salary.change')}</Button>
            <Button className="max-sm:w-full" onClick={() => setDialog('edit')}><Pencil />{t('common:actions.edit')}</Button>
          </>} />
      )}

      <Tiles className="mb-6" loading={loading && !data} items={[
        { label: t('detail.daysPresent'), value: s.days_present ?? 0, hint: t('detail.thisMonth') },
        { label: t('detail.halfDays'), value: s.half_days ?? 0 },
        { label: t('common:status.absent'), value: s.absent ?? 0, hint: t('detail.lateArrivals', { count: s.late ?? 0 }), tone: (s.absent ?? 0) > 0 ? 'danger' : undefined },
        { label: t('detail.hoursWorked'), value: `${s.hours ?? 0}h`, hint: t('detail.overtime', { hours: s.overtime_hours ?? 0 }) },
        { label: t('detail.earnedMtd'), value: money(s.earned_mtd), hint: t('detail.approvedAttendance'), tone: 'success' },
        { label: t('detail.advanceBalance'), value: money(s.outstanding_advance) },
      ]} />

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'overview' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="overview">{t('detail.tabs.overview')}</TabsTrigger>
          <TabsTrigger value="attendance">{t('detail.tabs.attendance')}</TabsTrigger>
          <TabsTrigger value="salary">{t('detail.tabs.salary')}</TabsTrigger>
          <TabsTrigger value="statement">{t('detail.tabs.statement')}</TabsTrigger>
          <TabsTrigger value="account">{t('detail.tabs.login')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          {!e ? <Skeleton className="h-64" /> : (
            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title={t('detail.personal')} bodyClassName="divide-y">
                <KV label={t('common:common.phone')}>{e.phone}</KV><KV label={t('common:common.email')}>{e.email ? <span className="break-all">{e.email}</span> : null}</KV><KV label={t('form.dob')}>{fmtDate(e.date_of_birth)}</KV>
                <KV label={t('common:common.address')}>{e.address}</KV><KV label={t('form.emergency')}>{e.emergency_contact}</KV>
              </Panel>
              <Panel title={t('detail.employment')} bodyClassName="divide-y">
                <KV label={t('employees.joined')}>{fmtDate(e.joining_date)}</KV>
                <KV label={t('form.shift')}>{e.shift ? `${e.shift.name} · ${e.shift.start_time?.slice(0, 5)}–${e.shift.end_time?.slice(0, 5)}` : t('form.companyDefault')}</KV>
                <KV label={t('detail.currentSite')}>{e.active_assignment?.site ? <Link className="text-primary hover:underline" to={`/sites/${e.active_assignment.site.id}`}>{e.active_assignment.site.name}</Link> : <Badge tone="warning">{t('common:common.unassigned')}</Badge>}</KV>
                <KV label={t('detail.assignedSince')}>{fmtDate(e.active_assignment?.assigned_from)}</KV>
                <KV label={t('detail.consent')}>{e.location_consent_at ? <Badge tone="success">{t('detail.consentGiven', { date: fmtDate(e.location_consent_at) })}</Badge> : <Badge>{t('detail.consentNot')}</Badge>}</KV>
                <KV label={t('employees.appLogin')}>{e.user ? <Badge tone={e.user.is_active ? 'success' : 'neutral'} dot className="max-w-[180px] truncate">{e.user.email}</Badge> : t('common:common.none')}</KV>
              </Panel>
              <Panel title={t('detail.payBank')} bodyClassName="divide-y">
                <KV label={t('employees.wage')}>{wageLabel(e.salary)}</KV>
                <KV label={t('detail.otRate')}>{e.salary?.overtime_rate_per_hour > 0 ? `${money(e.salary.overtime_rate_per_hour)}/h` : t('detail.otAuto')}</KV>
                <KV label={t('detail.paidLeaves')}>{t('detail.perMonthCount', { count: e.salary?.paid_leaves_per_month ?? 0 })}</KV>
                <KV label={t('form.bankAccount')}>{e.bank_account ? `•••• ${e.bank_account.slice(-4)}` : null}</KV>
                <KV label="IFSC">{e.bank_ifsc}</KV>
              </Panel>
              {e.assignments?.length > 0 && (
                <Panel title={t('detail.siteHistory')} className="lg:col-span-3" bodyClassName="px-0 pb-0">
                  <DataTable rows={[...e.assignments].reverse()}
                    renderMobile={(a) => (
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0"><p className="truncate text-[13px] font-medium">{a.site?.name || '—'}</p><p className="text-xs text-muted-foreground">{fmtDate(a.assigned_from)} → {a.is_active ? t('detail.current') : fmtDate(a.assigned_to)}</p></div>
                        {a.is_active && <Badge tone="success" dot>{t('detail.current')}</Badge>}
                      </div>
                    )}
                    columns={[
                    { key: 'site', header: t('common:common.site'), render: (a) => a.site?.name || '—' },
                    { key: 'assigned_from', header: t('common:common.from'), render: (a) => fmtDate(a.assigned_from) },
                    { key: 'assigned_to', header: t('common:common.to'), render: (a) => (a.is_active ? <Badge tone="success" dot>{t('detail.current')}</Badge> : fmtDate(a.assigned_to)) },
                  ]} />
                </Panel>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="attendance"><AttendanceTab employeeId={id} /></TabsContent>

        <TabsContent value="salary">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b p-4">
              <div className="min-w-0"><p className="text-sm font-semibold">{t('salary.structures')}</p><p className="text-xs text-muted-foreground">{t('salary.history')}</p></div>
              <Button size="sm" className="shrink-0" onClick={() => setDialog('salary')}><Wallet />{t('salary.change')}</Button>
            </div>
            <DataTable loading={loading && !data} rows={e?.salary_structures} empty={<EmptyState icon={Wallet} title={t('salary.none')} />}
              renderMobile={(r) => (
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-[13px] font-medium">{wageLabel(r)}</p><p className="text-xs text-muted-foreground">{t('salary.effectiveFrom')} {fmtDate(r.effective_from)}</p></div>
                  {r.is_current ? <Badge tone="success" dot>{t('detail.current')}</Badge> : <span className="text-xs text-muted-foreground">{t('salary.previous')}</span>}
                </div>
              )}
              columns={[
                { key: 'effective_from', header: t('salary.effectiveFrom'), render: (r) => fmtDate(r.effective_from) },
                { key: 'wage_type', header: t('common:common.type'), render: (r) => (r.wage_type === 'daily' ? t('form.dailyWage') : t('form.monthlySalary')) },
                { key: 'rate', header: t('salary.rate'), render: (r) => wageLabel(r) },
                { key: 'ot', header: t('salary.otHour'), render: (r) => (r.overtime_rate_per_hour > 0 ? money(r.overtime_rate_per_hour) : t('salary.auto')) },
                { key: 'pl', header: t('detail.paidLeaves'), render: (r) => r.paid_leaves_per_month },
                { key: 'cur', header: '', render: (r) => (r.is_current ? <Badge tone="success" dot>{t('detail.current')}</Badge> : <span className="text-xs text-muted-foreground">{t('salary.previous')}</span>) },
              ]} />
          </Card>
        </TabsContent>

        <TabsContent value="statement"><StatementTab employeeId={id} /></TabsContent>

        <TabsContent value="account">{e ? <AccountPanel key={e.user?.id || 'new'} employee={e} onSaved={refetch} /> : <Skeleton className="h-64" />}</TabsContent>
      </Tabs>

      {e && (
        <>
          <EmployeeFormDialog open={dialog === 'edit'} employee={e} onOpenChange={(v) => !v && setDialog(null)} onSaved={refetch} />
          <SalaryDialog open={dialog === 'salary'} employee={e} onOpenChange={(v) => !v && setDialog(null)} onSaved={refetch} />
          <AssignDialog open={dialog === 'assign'} employee={e} onOpenChange={(v) => !v && setDialog(null)} onSaved={refetch} />
        </>
      )}
    </div>
  )
}
