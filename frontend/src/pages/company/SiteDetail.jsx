import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft, Building2, CalendarCheck2, HandCoins, IndianRupee, Landmark, Mail, MapPin, Pencil, Percent, Phone, Plus, Receipt, TrendingUp, UserMinus, UserPlus, Users, Wallet,
} from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, fmtTime, minutesToHM, money, monthStart, num, pct, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { Input, SearchInput } from '@/components/ui/input'
import { Avatar, EmptyState, ErrorState, KV, Progress, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'
import Tiles from './components/workforce/Tiles'
import { DataTable } from '@/components/ui/table'
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Bars, Donut, Legendish, C } from '@/components/charts'
import MapView from '@/components/map/MapView'
import SiteFormDialog from './components/workforce/SiteFormDialog'
import { ClientPaymentDialog, ExpenseDialog } from './components/workforce/LedgerDialogs'
import { FenceBadge } from './components/workforce/AttendanceDialogs'
import { useLookups } from './components/workforce/useLookups'
import { wageLabel } from './components/workforce/wage'

function AssignEmployeesDialog({ open, onOpenChange, siteId, assignedIds, onSaved }) {
  const { t } = useTranslation('workforce')
  const { employees } = useLookups()
  const [selected, setSelected] = useState([])
  const [q, setQ] = useState('')
  const m = useMutation()
  useEffect(() => { if (open) { setSelected([]); setQ('') } }, [open])
  const list = employees.filter((e) => !assignedIds.includes(e.id) && `${e.name} ${e.employee_code} ${e.designation}`.toLowerCase().includes(q.toLowerCase()))
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const submit = async () => {
    if (!selected.length) return
    await m.run('post', `/company/sites/${siteId}/assign`, { employee_ids: selected }, { success: t('team.assignedToast', { count: selected.length }) })
    onOpenChange(false)
    onSaved?.()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('team.assignTitle')} description={t('team.assignText')}
      loading={m.loading} onSubmit={submit} submitLabel={selected.length ? t('team.assignN', { count: selected.length }) : t('assign.submit')}>
      <SearchInput placeholder={t('team.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      <div className="max-h-80 divide-y overflow-y-auto rounded-xl border scrollbar-thin">
        {list.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t('team.noMore')}</p>}
        {list.map((e) => (
          <label key={e.id} className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 transition hover:bg-muted/50', selected.includes(e.id) && 'bg-primary/5')}>
            <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
            <Avatar name={e.name} className="h-7 w-7" />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{e.name}</span><span className="text-xs text-muted-foreground">{e.employee_code} · {e.designation}</span></span>
          </label>
        ))}
      </div>
    </FormDialog>
  )
}

const CAT_COLORS = { labour: C[0], material: C[1], transportation: C[2], equipment: C[3], subcontractor: C[4], other: 'hsl(var(--muted-foreground))' }

function FinanceTab({ site }) {
  const { t } = useTranslation('workforce')
  const [range, setRange] = useState({ from: site.start_date || monthStart(), to: today() })
  const [group, setGroup] = useState('month')
  const { data, loading, error, refetch } = useApi(`/company/sites/${site.id}/finance`, { params: { ...range, group } })
  const s = data?.summary
  const breakdown = useMemo(() => {
    if (!s) return []
    return [{ name: t('pl.labour'), value: s.labour_cost, color: CAT_COLORS.labour },
      ...Object.entries(s.expenses_by_category).map(([k, v]) => ({ name: t(`common:expenseCategory.${k}`), value: v, color: CAT_COLORS[k] }))]
      .filter((d) => d.value > 0).map((d) => ({ ...d, display: money(d.value) }))
  }, [s, t])

  const presets = [
    { label: t('pl.thisMonth'), from: monthStart(), to: today() },
    { label: t('pl.projectToDate'), from: site.start_date || '2020-01-01', to: today() },
  ]

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:w-auto">
            <Input type="date" aria-label={t('common:common.from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="sm:w-40" />
            <span className="text-muted-foreground">→</span>
            <Input type="date" aria-label={t('common:common.to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="sm:w-40" />
          </div>
          {presets.map((p) => <Button key={p.label} size="sm" variant="ghost" onClick={() => setRange({ from: p.from, to: p.to })}>{p.label}</Button>)}
        </div>
        <div className="lg:ml-auto"><Segmented value={group} onChange={setGroup} options={[{ value: 'day', label: t('pl.daily') }, { value: 'week', label: t('pl.weekly') }, { value: 'month', label: t('pl.monthly') }]} /></div>
      </Card>

      {error && !data ? <ErrorState message={error} onRetry={refetch} /> : (
        <>
          <Tiles loading={!s} desktopCols="lg:grid-cols-4" items={[
            { label: t('pl.revenue'), value: money(s?.revenue), hint: s && t('pl.inclAdvance', { amount: money(s.advance_received, { compact: true }) }), tone: 'success' },
            { label: t('pl.labourCost'), value: money(s?.labour_cost), hint: t('pl.fromAttendance') },
            { label: t('pl.otherExpenses'), value: money(s?.other_expenses), hint: t('pl.otherExpensesHint') },
            { label: t('pl.totalProjectCost'), value: money(s?.total_cost) },
            { label: t('pl.netProfit'), value: money(s?.net_profit), tone: s?.net_profit >= 0 ? 'success' : 'danger' },
            { label: t('pl.profitMargin'), value: pct(s?.profit_margin) },
            { label: t('pl.remainingPayments'), value: money(s?.outstanding_receivable), hint: s && t('pl.ofContract', { amount: money(s.contract_value, { compact: true }) }), tone: 'warning' },
            { label: t('sites.budgetUsed'), value: pct(s?.budget_used_percent), tone: s?.budget_used_percent > 100 ? 'danger' : undefined },
          ]} />

          <div className="grid gap-6 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title={t('pl.revenueVsCost')} description={t(`pl.grouped.${group}`)}>
              {loading && !data ? <Skeleton className="h-[280px]" /> : data?.timeseries?.length ? (
                <Bars data={data.timeseries} xKey="period" money height={280}
                  series={[{ key: 'revenue', name: t('pl.revenue'), color: 'hsl(var(--chart-2))' }, { key: 'labour', name: t('pl.labour'), color: 'hsl(var(--chart-1))' }, { key: 'expenses', name: t('pl.expenses'), color: 'hsl(var(--chart-3))' }]} />
              ) : <EmptyState icon={TrendingUp} title={t('pl.noActivity')} />}
            </Panel>
            <Panel title={t('pl.breakdown')} description={t('pl.breakdownText')}>
              {!s ? <Skeleton className="h-[280px]" /> : breakdown.length ? (
                <div className="space-y-4">
                  <Donut data={breakdown} money height={180} centerValue={money(s.total_cost, { compact: true })} centerLabel={t('pl.totalCost')} />
                  <Legendish items={breakdown} />
                </div>
              ) : <EmptyState icon={Receipt} title={t('pl.noCosts')} />}
            </Panel>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b p-4"><p className="text-sm font-semibold">{t('pl.employeeLabour')}</p><p className="text-xs text-muted-foreground">{t('pl.employeeLabourText')}</p></div>
            <DataTable rowKey="employee_id" loading={loading && !data} rows={data?.employee_labour}
              empty={<EmptyState icon={Users} title={t('pl.noLabour')} />}
              renderMobile={(r) => (
                <div className="flex items-center gap-3">
                  <Avatar name={r.name} className="h-8 w-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground tabular">{t('pl.daysHours', { days: num(r.days, 1), hours: num(r.hours, 1), ot: num(r.overtime_hours, 1) })}</p>
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold tabular">{money(r.labour_cost)}</span>
                </div>
              )}
              columns={[
                { key: 'name', header: t('common:common.employee'), render: (r) => <Link to={`/employees/${r.employee_id}`} className="flex items-center gap-2.5 hover:text-primary"><Avatar name={r.name} className="h-7 w-7" /><span><span className="block font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.employee_code} · {r.designation}</span></span></Link> },
                { key: 'days', header: t('pl.days'), align: 'right', render: (r) => num(r.days, 1) },
                { key: 'hours', header: t('pl.hours'), align: 'right', render: (r) => num(r.hours, 1) },
                { key: 'overtime_hours', header: t('pl.otHours'), align: 'right', render: (r) => num(r.overtime_hours, 1) },
                { key: 'labour_cost', header: t('pl.labourCost'), align: 'right', render: (r) => <span className="font-semibold">{money(r.labour_cost)}</span> },
                { key: 'share', header: t('pl.share'), render: (r) => <div className="w-28"><Progress value={s?.labour_cost ? (r.labour_cost / s.labour_cost) * 100 : 0} /></div> },
              ]} />
          </Card>
        </>
      )}
    </div>
  )
}

function LedgerTab({ site, onChanged }) {
  const { t } = useTranslation('workforce')
  const [dialog, setDialog] = useState(null)
  const exp = useApi('/company/expenses', { params: { site_id: site.id, per_page: 10 } })
  const pay = useApi('/company/client-payments', { params: { site_id: site.id, per_page: 10 } })
  const refresh = () => { exp.refetch(); pay.refetch(); onChanged?.() }
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <div className="min-w-0"><p className="text-sm font-semibold">{t('ledger.clientPayments')}</p><p className="text-xs text-muted-foreground">{t('ledger.total', { amount: money(pay.data?.total) })}</p></div>
          <Button size="sm" className="shrink-0" onClick={() => setDialog('payment')}><Plus />{t('ledger.recordPayment')}</Button>
        </div>
        <DataTable loading={pay.loading} error={pay.error} rows={pay.data?.list?.data} empty={<EmptyState icon={Landmark} title={t('ledger.noPayments')} />}
          renderMobile={(p) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[13px] font-medium">{fmtDate(p.received_on)}</p><p className="truncate text-xs text-muted-foreground">{t(`ledger.paymentType.${p.payment_type}`)} · {p.reference || t(`common:payment.${p.payment_method}`)}</p></div>
              <span className="shrink-0 text-[13px] font-semibold text-success tabular">{money(p.amount)}</span>
            </div>
          )}
          columns={[
            { key: 'received_on', header: t('common:common.date'), render: (p) => fmtDate(p.received_on) },
            { key: 'payment_type', header: t('common:common.type'), render: (p) => <Badge tone={p.payment_type === 'advance' ? 'violet' : 'info'}>{t(`ledger.paymentType.${p.payment_type}`)}</Badge> },
            { key: 'reference', header: t('common:common.reference'), render: (p) => <span className="text-muted-foreground">{p.reference || t(`common:payment.${p.payment_method}`)}</span> },
            { key: 'amount', header: t('common:common.amount'), align: 'right', render: (p) => <span className="font-semibold text-success">{money(p.amount)}</span> },
          ]} />
        <div className="border-t px-4 py-2.5 text-right"><Link to={`/client-payments?site_id=${site.id}`} className="text-xs font-medium text-primary hover:underline">{t('ledger.viewPayments')} →</Link></div>
      </Card>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b p-4">
          <div className="min-w-0"><p className="text-sm font-semibold">{t('common:nav.expenses')}</p><p className="text-xs text-muted-foreground">{t('ledger.total', { amount: money(exp.data?.total) })}</p></div>
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => setDialog('expense')}><Plus />{t('ledger.addExpense')}</Button>
        </div>
        <DataTable loading={exp.loading} error={exp.error} rows={exp.data?.list?.data} empty={<EmptyState icon={Receipt} title={t('ledger.noExpenses')} />}
          renderMobile={(e) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[13px] font-medium">{fmtDate(e.expense_date)} · {t(`common:expenseCategory.${e.category}`)}</p><p className="truncate text-xs text-muted-foreground">{e.vendor || e.description || '—'}</p></div>
              <span className="shrink-0 text-[13px] font-semibold tabular">{money(e.amount)}</span>
            </div>
          )}
          columns={[
            { key: 'expense_date', header: t('common:common.date'), render: (e) => fmtDate(e.expense_date) },
            { key: 'category', header: t('common:common.category'), render: (e) => <Badge>{t(`common:expenseCategory.${e.category}`)}</Badge> },
            { key: 'vendor', header: t('ledger.vendor'), render: (e) => <span className="block max-w-[160px] truncate text-muted-foreground">{e.vendor || e.description || '—'}</span> },
            { key: 'amount', header: t('common:common.amount'), align: 'right', render: (e) => <span className="font-semibold">{money(e.amount)}</span> },
          ]} />
        <div className="border-t px-4 py-2.5 text-right"><Link to={`/expenses?site_id=${site.id}`} className="text-xs font-medium text-primary hover:underline">{t('ledger.viewExpenses')} →</Link></div>
      </Card>
      <ExpenseDialog open={dialog === 'expense'} onOpenChange={(v) => !v && setDialog(null)} siteId={site.id} onSaved={refresh} />
      <ClientPaymentDialog open={dialog === 'payment'} onOpenChange={(v) => !v && setDialog(null)} siteId={site.id} onSaved={refresh} />
    </div>
  )
}

export default function SiteDetail() {
  const { t } = useTranslation('workforce')
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'overview'
  const { data, loading, error, refetch } = useApi(`/company/sites/${id}`)
  const [dialog, setDialog] = useState(null)
  const [unassign, setUnassign] = useState(null)
  const m = useMutation()

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />
  const site = data?.site
  const f = data?.finance
  const today_ = data?.today || []
  const present = today_.filter((a) => a.punch_in_at).length

  const doUnassign = async () => {
    await m.run('delete', `/company/sites/${id}/employees/${unassign.id}`, null, { success: t('team.removedToast', { name: unassign.name }) })
    setUnassign(null)
    refetch()
  }

  return (
    <div className="animate-fade-in">
      <Button variant="ghost" size="sm" className="mb-3 -ml-2 text-muted-foreground" onClick={() => nav('/sites')}><ArrowLeft />{t('common:nav.sites')}</Button>
      {!site ? <div className="mb-6 space-y-2"><Skeleton className="h-7 w-72" /><Skeleton className="h-4 w-96" /></div> : (
        <PageHeader title={site.name}
          description={<span className="flex flex-wrap items-center gap-2">{site.code && <span className="font-mono text-xs">{site.code}</span>}<span className="min-w-0 break-words">{site.address || t('detail.noAddress')}</span>{site.project && <Badge tone="primary">{site.project.name}</Badge>}<StatusBadge status={site.status} /></span>}
          actions={<>
            <Button variant="outline" className="max-sm:flex-1" onClick={() => setDialog('assign')}><UserPlus />{t('team.assignTitle')}</Button>
            <Button className="max-sm:flex-1" onClick={() => setDialog('edit')}><Pencil />{t('siteForm.editTitle')}</Button>
          </>} />
      )}

      <Tiles className="mb-6" desktopCols="md:grid-cols-5" loading={!f || !data} items={[
        { label: t('pl.revenue'), value: money(f?.revenue, { compact: true }), hint: t('ledger.clientPayments'), tone: 'success' },
        { label: t('pl.totalCost'), value: money(f?.total_cost, { compact: true }), hint: f && t('pl.labourValue', { amount: money(f.labour_cost, { compact: true }) }) },
        { label: t('pl.netProfit'), value: money(f?.net_profit, { compact: true }), hint: f && f.profit_margin != null ? t('pl.marginValue', { value: Number(f.profit_margin).toFixed(1) }) : undefined, tone: f?.net_profit >= 0 ? 'success' : 'danger' },
        { label: t('pl.receivable'), value: money(f?.outstanding_receivable, { compact: true }), hint: f && t('pl.ofContract', { amount: money(f.contract_value, { compact: true }) }), tone: 'warning' },
        { label: t('detail.onSiteToday'), value: `${present} / ${data?.employees?.length ?? 0}` },
      ]} />

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'overview' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="overview">{t('detail.tabs.overview')}</TabsTrigger>
          <TabsTrigger value="employees">{t('detail.tabs.team', { count: data?.employees?.length ?? 0 })}</TabsTrigger>
          <TabsTrigger value="finance">{t('detail.tabs.pl')}</TabsTrigger>
          <TabsTrigger value="ledger">{t('detail.tabs.ledger')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          {!site ? <Skeleton className="h-96" /> : (
            <div className="grid gap-6 xl:grid-cols-3">
              <Panel className="xl:col-span-2" title={t('detail.locationToday')} description={site.latitude ? t('detail.radius', { m: site.geofence_radius_m }) : t('detail.noCoords')}>
                {site.latitude ? (
                  <MapView height={360} sites={[site]}
                    markers={today_.filter((a) => a.punch_in_lat).map((a) => ({
                      id: a.id, lat: a.punch_out_lat ?? a.punch_in_lat, lng: a.punch_out_lng ?? a.punch_in_lng, label: a.employee?.name,
                      sub: `${t('att.in')} ${fmtTime(a.punch_in_at)}${a.punch_out_at ? ` · ${t('att.out')} ${fmtTime(a.punch_out_at)}` : ''}`,
                      tone: a.punch_in_within_fence === false ? 'danger' : a.punch_out_at ? 'primary' : 'success',
                    }))} />
                ) : <EmptyState icon={MapPin} title={t('detail.noFence')} action={<Button size="sm" onClick={() => setDialog('edit')}>{t('detail.setLocation')}</Button>} />}
              </Panel>
              <div className="space-y-6">
                <Panel title={t('detail.client')} bodyClassName="divide-y">
                  <KV label={t('common:common.name')}>{site.client_name}</KV>
                  <KV label={t('common:common.phone')}>{site.client_phone ? <a href={`tel:${site.client_phone}`} className="inline-flex items-center gap-1 text-primary"><Phone className="h-3 w-3" />{site.client_phone}</a> : null}</KV>
                  <KV label={t('common:common.email')}>{site.client_email ? <a href={`mailto:${site.client_email}`} className="inline-flex items-center gap-1 break-all text-primary"><Mail className="h-3 w-3" />{site.client_email}</a> : null}</KV>
                </Panel>
                <Panel title={t('siteForm.project')} bodyClassName="divide-y">
                  <KV label={t('siteForm.contractValue')}>{money(site.contract_value)}</KV>
                  <KV label={t('siteForm.budget')}>{money(site.budget)}</KV>
                  <KV label={t('siteForm.startDate')}>{fmtDate(site.start_date)}</KV>
                  <KV label={t('siteForm.endDate')}>{fmtDate(site.end_date)}</KV>
                  {f?.budget > 0 && <div className="space-y-1.5 py-3"><div className="flex justify-between text-xs"><span className="text-muted-foreground">{t('sites.budgetUsed')}</span><span className="font-medium">{pct(f.budget_used_percent)}</span></div><Progress value={f.budget_used_percent} tone={f.budget_used_percent > 100 ? 'danger' : f.budget_used_percent > 80 ? 'warning' : 'primary'} /></div>}
                </Panel>
              </div>
              <Card className="overflow-hidden xl:col-span-3">
                <div className="border-b p-4"><p className="text-sm font-semibold">{t('detail.todayAttendance')}</p></div>
                <DataTable rows={today_} empty={<EmptyState icon={CalendarCheck2} title={t('detail.noAttendanceToday')} />}
                  renderMobile={(a) => (
                    <div className="flex items-center gap-3">
                      <Avatar name={a.employee?.name} className="h-8 w-8" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium">{a.employee?.name}</p>
                        <p className="text-xs text-muted-foreground tabular">{fmtTime(a.punch_in_at)} → {a.punch_in_at && !a.punch_out_at ? t('att.now') : fmtTime(a.punch_out_at)}{a.worked_minutes ? ` · ${minutesToHM(a.worked_minutes)}` : ''}</p>
                      </div>
                      <StatusBadge status={a.punch_in_at && !a.punch_out_at ? 'working' : a.status} />
                    </div>
                  )}
                  columns={[
                    { key: 'emp', header: t('common:common.employee'), render: (a) => <div className="flex items-center gap-2.5"><Avatar name={a.employee?.name} className="h-7 w-7" /><span className="font-medium">{a.employee?.name}</span></div> },
                    { key: 'in', header: t('att.punchIn'), render: (a) => fmtTime(a.punch_in_at) },
                    { key: 'out', header: t('att.punchOut'), render: (a) => (a.punch_in_at && !a.punch_out_at ? <StatusBadge status="working" /> : fmtTime(a.punch_out_at)) },
                    { key: 'worked', header: t('att.worked'), render: (a) => (a.worked_minutes ? minutesToHM(a.worked_minutes) : '—') },
                    { key: 'fence', header: t('att.geofence'), render: (a) => <FenceBadge within={a.punch_in_within_fence} distance={a.punch_in_distance_m} /> },
                    { key: 'status', header: t('common:common.status'), render: (a) => <StatusBadge status={a.status} /> },
                  ]} />
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="employees">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b p-4">
              <p className="text-sm font-semibold">{t('team.assigned')}</p>
              <Button size="sm" onClick={() => setDialog('assign')}><UserPlus />{t('assign.submit')}</Button>
            </div>
            <DataTable loading={loading && !data} rows={data?.employees}
              empty={<EmptyState icon={Users} title={t('team.empty')} description={t('team.emptyText')} action={<Button size="sm" onClick={() => setDialog('assign')}><UserPlus />{t('team.assignTitle')}</Button>} />}
              onRowClick={(e) => nav(`/employees/${e.id}`)}
              renderMobile={(e) => {
                const a = today_.find((x) => x.employee_id === e.id)
                return (
                  <div className="flex items-center gap-3">
                    <Avatar name={e.name} className="h-8 w-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{e.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{e.employee_code} · {e.designation || '—'} · {wageLabel(e.salary)}</p>
                    </div>
                    <StatusBadge status={a ? (a.punch_in_at && !a.punch_out_at ? 'working' : a.status) : 'not_punched'} />
                    <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={t('common:actions.remove')} onClick={(ev) => { ev.stopPropagation(); setUnassign(e) }}><UserMinus /></Button>
                  </div>
                )
              }}
              columns={[
                { key: 'name', header: t('common:common.employee'), render: (e) => <div className="flex items-center gap-2.5"><Avatar name={e.name} className="h-8 w-8" /><div><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.employee_code}</p></div></div> },
                { key: 'designation', header: t('form.designation') },
                { key: 'phone', header: t('common:common.phone'), render: (e) => <span className="text-muted-foreground">{e.phone || '—'}</span> },
                { key: 'wage', header: t('employees.wage'), render: (e) => wageLabel(e.salary) },
                { key: 'since', header: t('team.since'), render: (e) => fmtDate(e.pivot?.assigned_from) },
                { key: 'today', header: t('common:common.today'), render: (e) => { const a = today_.find((x) => x.employee_id === e.id); return a ? <StatusBadge status={a.punch_in_at && !a.punch_out_at ? 'working' : a.status} /> : <StatusBadge status="not_punched" /> } },
                { key: 'x', header: '', align: 'right', render: (e) => <Button variant="ghost" size="sm" className="text-destructive" onClick={(ev) => { ev.stopPropagation(); setUnassign(e) }}><UserMinus />{t('common:actions.remove')}</Button> },
              ]} />
          </Card>
        </TabsContent>

        <TabsContent value="finance">{site ? <FinanceTab site={site} /> : <Skeleton className="h-96" />}</TabsContent>
        <TabsContent value="ledger">{site ? <LedgerTab site={site} onChanged={refetch} /> : <Skeleton className="h-96" />}</TabsContent>
      </Tabs>

      {site && (
        <>
          <SiteFormDialog open={dialog === 'edit'} site={site} onOpenChange={(v) => !v && setDialog(null)} onSaved={refetch} />
          <AssignEmployeesDialog open={dialog === 'assign'} onOpenChange={(v) => !v && setDialog(null)} siteId={site.id} assignedIds={(data?.employees || []).map((e) => e.id)} onSaved={refetch} />
        </>
      )}
      <ConfirmDialog open={!!unassign} onOpenChange={(v) => !v && setUnassign(null)} loading={m.loading} onConfirm={doUnassign} destructive
        title={t('team.removeTitle', { name: unassign?.name })} confirmLabel={t('common:actions.remove')} description={t('team.removeText')} />
    </div>
  )
}
