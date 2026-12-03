import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { addDays, differenceInCalendarDays, endOfMonth, format, startOfMonth, startOfWeek, subMonths, subWeeks } from 'date-fns'
import { AlertTriangle, CalendarRange, Calculator, ChevronDown, Clock, Eye, IndianRupee, Inbox, SlidersHorizontal, Users, Wallet, WalletCards } from 'lucide-react'
import { toast } from 'sonner'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { SearchInput, Select } from '@/components/ui/input'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { MetricStrip, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import PayslipDialog from './components/finance/PayslipDialog'
import SettleDialog from './components/finance/SettleDialog'
import WageRegister from './components/finance/WageRegister'
import WhatsAppDialog from './components/finance/WhatsAppDialog'
import { WhatsAppIcon } from './components/finance/WaBubble'
import { DateRange, MobileRow, methodLabel, pageMeta, useLookups } from './components/finance/shared'

const ymd = (d) => format(d, 'yyyy-MM-dd')

/** Date presets for day-basis settlement. Weeks start on Monday. */
function presetRange(key) {
  const now = new Date()
  const monday = startOfWeek(now, { weekStartsOn: 1 })
  switch (key) {
    case 'lastWeek': { const s = subWeeks(monday, 1); return { from: ymd(s), to: ymd(addDays(s, 6)) } }
    case 'last7': return { from: ymd(addDays(now, -6)), to: ymd(now) }
    case 'thisMonth': return { from: ymd(startOfMonth(now)), to: ymd(now) }
    case 'lastMonth': { const p = subMonths(now, 1); return { from: ymd(startOfMonth(p)), to: ymd(endOfMonth(p)) } }
    default: return { from: ymd(monday), to: ymd(now) }
  }
}
const PRESETS = ['thisWeek', 'lastWeek', 'last7', 'thisMonth', 'lastMonth']

function RangeBar({ preset, range, onPreset, onRange, site, onSite, search, onSearch }) {
  const { t } = useTranslation('finance')
  const { sites } = useLookups()
  const [open, setOpen] = useState(false) // phone: dates / site / search are tucked away until needed
  const siteName = sites.find((x) => String(x.id) === String(site))?.name
  const summary = [`${fmtDate(range.from, 'd MMM')} – ${fmtDate(range.to, 'd MMM')}`, siteName || t('wages.allSites'), search && `“${search}”`].filter(Boolean).join(' · ')
  return (
    <Card className="p-3 sm:p-4">
      <div className="flex flex-col gap-2.5 lg:gap-3">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 scrollbar-thin">
          {[...PRESETS, 'custom'].map((p) => (
            <button key={p} type="button" onClick={() => { if (p === 'custom') setOpen(true); else onPreset(p) }}
              className={cn('h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95 sm:h-8 sm:px-3 sm:text-[12.5px]',
                preset === p ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                p === 'custom' && 'hidden lg:inline-flex lg:cursor-default max-lg:inline-flex')}>
              {t(`wages.presets.${p}`)}
            </button>
          ))}
        </div>

        {/* Phone: one compact line that expands into the filters */}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="flex min-h-11 items-center gap-2.5 rounded-lg bg-muted/50 px-3 text-left text-[13px] lg:hidden">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate font-medium tabular">{summary}</span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </button>

        <div className={cn('flex-col gap-2 lg:flex lg:flex-row lg:items-center', open ? 'flex' : 'hidden')}>
          <div className="flex min-w-0 items-center gap-2">
            <CalendarRange className="hidden h-4 w-4 shrink-0 text-muted-foreground lg:block" />
            <DateRange from={range.from} to={range.to} onChange={onRange} className="flex-1" />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:ml-auto lg:flex">
            <Select value={site} onChange={(e) => onSite(e.target.value)} placeholder={t('wages.allSites')} className="lg:w-52">
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <SearchInput value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t('wages.search')} className="lg:w-60" />
          </div>
        </div>
      </div>
    </Card>
  )
}

/** Phone summary: two big numbers + a quiet line, instead of six tiles. */
function MobileSummary({ tot, rows, loading }) {
  const { t } = useTranslation('finance')
  const toPay = tot.net_payable > 0 ? tot.outstanding : tot.earned
  return (
    <Card className="overflow-hidden sm:hidden">
      <div className="grid grid-cols-2 divide-x">
        <div className="px-4 py-4">
          <p className="text-[12px] text-muted-foreground">{t('wages.kpi.earned')}</p>
          {loading ? <div className="mt-2 h-7 w-20 animate-pulse rounded bg-muted" /> : <p className="mt-1 text-[24px] font-semibold leading-none tracking-[-0.02em] tabular">{money(tot.earned, { compact: true })}</p>}
          <p className="mt-1.5 text-[11.5px] text-muted-foreground">{t('wages.kpi.workers', { count: rows.filter((r) => r.days > 0).length })} · {num(tot.man_days, 1)} {t('common:common.days')}</p>
        </div>
        <div className="px-4 py-4">
          <p className="text-[12px] text-muted-foreground">{tot.net_payable > 0 ? t('wages.kpi.outstanding') : t('wages.kpi.toPaySoon')}</p>
          {loading ? <div className="mt-2 h-7 w-20 animate-pulse rounded bg-muted" /> : <p className={cn('mt-1 text-[24px] font-semibold leading-none tracking-[-0.02em] tabular', toPay > 0 && 'text-primary')}>{money(toPay, { compact: true })}</p>}
          <p className="mt-1.5 text-[11.5px] text-muted-foreground">{t('wages.kpi.paid')} {money(tot.paid, { compact: true })}</p>
        </div>
      </div>
    </Card>
  )
}

function Settlement({ params, range, onOpenPayslip }) {
  const { t } = useTranslation('finance')
  const nav = useNavigate()
  const { data, loading, error, refetch } = useApi('/company/wages/summary', { params })
  const [selected, setSelected] = useState([])
  const [settleRow, setSettleRow] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [waIds, setWaIds] = useState(null) // employee ids for the WhatsApp dialog
  const m = useMutation()
  const rows = useMemo(() => (data?.rows || []).map((r) => ({ ...r, id: r.employee.id })), [data])
  const tot = data?.totals || {}
  const first = loading && !data

  const hasWages = (r) => r.earned > 0 || (r.payroll && r.payroll.net_payable > 0)
  const waAllIds = rows.filter(hasWages).map((r) => r.employee.id)
  const selectable = (r) => r.state === 'unsettled' && r.earned > 0 && r.has_salary
  const selectableIds = rows.filter(selectable).map((r) => r.employee.id)
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id))
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const prepare = async (ids) => {
    if (ids.length === 1) setBusyId(ids[0])
    try {
      const res = await m.run('post', '/company/wages/prepare', { from: range.from, to: range.to, employee_ids: ids })
      if (res.payroll_ids.length) toast.success(t('wages.toast.prepared', { count: res.payroll_ids.length }))
      if (res.skipped?.length) {
        toast.warning(t('wages.toast.skippedTitle', { count: res.skipped.length }), {
          description: res.skipped.slice(0, 4).map((s) => `${s.employee}: ${s.reason}`).join('\n'),
          duration: 9000,
        })
      }
      setSelected([])
      refetch({ silent: true })
    } catch { /* toast shown by useMutation */ } finally { setBusyId(null) }
  }

  const stateBadge = (r) => {
    if (r.state === 'unsettled') return r.earned > 0 ? <Badge tone="warning" dot>{t('wages.state.unsettled')}</Badge> : <Badge tone="neutral">{t('wages.state.noEarnings')}</Badge>
    if (r.state === 'overlap') return <Badge tone="info" dot>{t('wages.state.overlap')}</Badge>
    return <StatusBadge status={r.state} />
  }

  const waButton = (r) => (
    <Button size="icon" variant="ghost" data-testid="wa-send-one" disabled={!hasWages(r)} onClick={(e) => { e.stopPropagation(); setWaIds([r.employee.id]) }}
      aria-label={hasWages(r) ? t('wa.sendOne') : t('wa.noWages')} title={hasWages(r) ? t('wa.sendOne') : t('wa.noWages')}
      className="text-[#1fa855] hover:bg-[#25D366]/10 hover:text-[#1fa855] disabled:text-muted-foreground">
      <WhatsAppIcon className="h-[17px] w-[17px]" />
    </Button>
  )

  const mainAction = (r, compact) => {
    if (r.state === 'unsettled') {
      return r.earned > 0 ? (
        <Button size="sm" variant="outline" disabled={!r.has_salary} loading={busyId === r.employee.id} onClick={(e) => { e.stopPropagation(); prepare([r.employee.id]) }}>
          <Calculator />{t('wages.actions.prepare')}
        </Button>
      ) : null
    }
    if (r.state === 'overlap') {
      const o = r.overlaps?.[0]
      return o ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onOpenPayslip(o.id) }}><Eye />{compact ? '' : t('wages.actions.view')}</Button> : null
    }
    const canPay = r.payroll && (r.state === 'draft' ? r.payroll.net_payable > 0 : r.payroll.outstanding > 0)
    return (
      <>
        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onOpenPayslip(r.payroll.id) }} aria-label={t('wages.actions.view')} title={t('wages.actions.view')}><Eye /></Button>
        {canPay && <Button size="sm" onClick={(e) => { e.stopPropagation(); setSettleRow(r) }}><Wallet />{t('wages.actions.settle')}</Button>}
      </>
    )
  }

  const actions = (r, compact) => (
    <div className="flex items-center justify-end gap-1.5">
      {waButton(r)}
      {mainAction(r, compact)}
    </div>
  )

  const subLine = (r) => (r.state === 'overlap' && r.overlaps?.[0]
    ? t('wages.overlapWith', { from: fmtDate(r.overlaps[0].from, 'd MMM'), to: fmtDate(r.overlaps[0].to, 'd MMM') })
    : `${r.employee.employee_code}${r.site ? ` · ${r.site}` : ''}`)
  const paidTill = (r) => `${t('wages.cols.lastPaid')}: ${r.last_settled_to ? fmtDate(r.last_settled_to, 'd MMM') : t('wages.never')}`

  const columns = [
    { key: 'sel', header: (
      <input type="checkbox" aria-label={t('wages.actions.selectAll')} className="h-4 w-4 accent-[hsl(var(--primary))]" disabled={!selectableIds.length}
        checked={allSelected} onChange={() => setSelected(allSelected ? [] : selectableIds)} />
    ), headerClassName: 'w-10', className: 'w-10', render: (r) => (
      <input type="checkbox" aria-label={t('wages.actions.select')} className="h-4 w-4 accent-[hsl(var(--primary))]" disabled={!selectable(r)}
        checked={selected.includes(r.employee.id)} onChange={() => toggle(r.employee.id)} onClick={(e) => e.stopPropagation()} />
    ) },
    { key: 'worker', header: t('wages.cols.worker'), render: (r) => (
      <div className="flex items-center gap-2.5">
        <Avatar name={r.employee.name} className="h-8 w-8" />
        <div className="min-w-0">
          <p className="font-medium">{r.employee.name}</p>
          <p className={cn('max-w-[190px] truncate text-[11.5px] text-muted-foreground', r.state === 'overlap' && 'text-info')}>{subLine(r)}</p>
          <p className="text-[11px] text-muted-foreground/80">{paidTill(r)}</p>
        </div>
      </div>
    ) },
    { key: 'rate', header: t('wages.cols.rate'), align: 'right', render: (r) => <span className="text-muted-foreground">{money(r.rate)}</span> },
    { key: 'days', header: t('wages.cols.days'), align: 'right', render: (r) => (
      <div>
        <p>{num(r.days, 1)}{r.pending_days > 0 && <span className="ml-1 text-[11px] font-medium text-warning" title={t('wages.kpi.pending')}>+{r.pending_days}?</span>}</p>
        {r.ot_hours > 0 && <p className="text-[11px] text-muted-foreground">OT {num(r.ot_hours, 1)}h</p>}
      </div>
    ) },
    { key: 'earned', header: t('wages.cols.earned'), align: 'right', render: (r) => <span className="font-semibold">{money(r.earned)}</span> },
    { key: 'advance', header: t('wages.cols.advance'), align: 'right', render: (r) => (r.advance_balance > 0 ? <span className="text-warning">{money(r.advance_balance)}</span> : <span className="text-muted-foreground">—</span>) },
    { key: 'net', header: t('wages.cols.net'), align: 'right', render: (r) => (r.payroll ? (
      <div>
        <p className="font-semibold">{money(r.payroll.net_payable)}</p>
        {r.payroll.paid_amount > 0 && r.payroll.outstanding > 0 && <p className="text-[11px] text-muted-foreground">{t('wages.kpi.outstanding')} {money(r.payroll.outstanding)}</p>}
      </div>
    ) : <span className="text-muted-foreground">—</span>) },
    { key: 'state', header: t('wages.cols.state'), render: stateBadge },
    { key: 'action', header: '', align: 'right', render: (r) => actions(r) },
  ]

  return (
    <div className="space-y-4">
      <MobileSummary tot={tot} rows={rows} loading={first} />
      <MetricStrip loading={first} className="max-sm:hidden lg:[&>div]:grid-cols-6" items={[
        { label: t('wages.kpi.manDays'), value: num(tot.man_days, 1), hint: t('wages.kpi.workers', { count: rows.filter((r) => r.days > 0).length }), icon: Users },
        { label: t('wages.kpi.earned'), value: money(tot.earned, { compact: true }), hint: t('wages.kpi.inRange'), icon: IndianRupee },
        { label: t('wages.kpi.prepared'), value: money(tot.net_payable, { compact: true }), hint: t('wages.kpi.afterAdvance'), icon: Calculator },
        { label: t('wages.kpi.paid'), value: money(tot.paid, { compact: true }), hint: tot.net_payable ? t('wages.kpi.ofPrepared', { pct: Math.round((tot.paid / tot.net_payable) * 100) }) : '—', icon: WalletCards, tone: tot.paid > 0 ? 'success' : undefined },
        { label: t('wages.kpi.outstanding'), value: money(tot.outstanding, { compact: true }), hint: t('wages.kpi.toPay'), icon: Wallet },
        { label: t('wages.kpi.pending'), value: num(tot.pending_days), hint: tot.pending_days ? t('wages.kpi.days', { count: tot.pending_days }) : t('wages.kpi.allClear'), icon: Clock, tone: tot.pending_days ? 'warning' : undefined },
      ]} />

      {tot.pending_days > 0 && (
        <Card className="flex items-center gap-3 border-warning/30 bg-warning/[0.06] p-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1 text-[12.5px] leading-snug sm:text-[13px]">{t('wages.pendingWarn', { count: tot.pending_days })}</span>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => nav('/approvals')}>{t('wages.reviewApprovals')}</Button>
        </Card>
      )}

      <Card className="overflow-hidden">
        {selected.length > 0 && (
          <div className="flex items-center gap-2 border-b bg-primary/[0.05] px-4 py-3 sm:px-5 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[4.9rem] max-lg:z-40 max-lg:flex-col max-lg:items-stretch max-lg:rounded-2xl max-lg:border max-lg:bg-card max-lg:shadow-elevated">
            <p className="flex-1 text-[13px] font-semibold max-lg:text-center">{t('wages.actions.selectedN', { count: selected.length, defaultValue: t('wages.actions.prepareN', { count: selected.length }) })}</p>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-2 sm:flex">
              <Button variant="ghost" size="sm" onClick={() => setSelected([])}>{t('wages.actions.clear')}</Button>
              <Button size="sm" variant="outline" onClick={() => setWaIds(selected)} className="text-[#1a8f4a] dark:text-[#34d27b]"><WhatsAppIcon />{t('wa.bulkShort', { count: selected.length, defaultValue: t('wa.bulk', { count: selected.length }) })}</Button>
              <Button size="sm" loading={m.loading && !busyId} onClick={() => prepare(selected)}><Calculator />{t('wages.actions.prepare')}</Button>
            </div>
          </div>
        )}
        {selected.length === 0 && (waAllIds.length > 0 || selectableIds.length > 1) && (
          <div className="flex flex-col gap-2 border-b px-3 py-2.5 text-[12.5px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <span className="hidden sm:inline">{t('wa.allHint', { count: waAllIds.length })}</span>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              {waAllIds.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setWaIds(waAllIds)} className="text-[#1a8f4a] dark:text-[#34d27b]"><WhatsAppIcon /><span className="sm:hidden">{t('wa.allShort')}</span><span className="hidden sm:inline">{t('wa.all')}</span></Button>
              )}
              {selectableIds.length > 1 && (
                <Button variant="soft" size="sm" onClick={() => prepare(selectableIds)} loading={m.loading && !busyId}><Calculator /><span className="sm:hidden">{t('wages.actions.prepareAllShort', { count: selectableIds.length })}</span><span className="hidden sm:inline">{t('wages.actions.prepareN', { count: selectableIds.length })}</span></Button>
              )}
            </div>
          </div>
        )}
        <DataTable columns={columns} rows={rows} loading={loading} error={error} onRetry={refetch}
          onRowClick={(r) => { if (r.payroll) onOpenPayslip(r.payroll.id) }}
          renderMobile={(r) => {
            const canPay = r.payroll && (r.state === 'draft' ? r.payroll.net_payable > 0 : r.payroll.outstanding > 0)
            const chips = [
              `${money(r.rate)}${t('common:common.perDay')}`,
              t('wages.dayCount', { count: r.days }),
              r.ot_hours > 0 && `OT ${num(r.ot_hours, 1)}h`,
              r.advance_balance > 0 && `${t('wages.cols.advance')} ${money(r.advance_balance)}`,
              r.pending_days > 0 && `${t('wages.kpi.days', { count: r.pending_days })} ?`,
            ].filter(Boolean)
            return (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  {selectable(r)
                    ? <label className="-my-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full active:bg-muted" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={t('wages.actions.select')} className="h-5 w-5 accent-[hsl(var(--primary))]" checked={selected.includes(r.employee.id)} onChange={() => toggle(r.employee.id)} />
                      </label>
                    : <Avatar name={r.employee.name} className="h-9 w-9" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{r.employee.name}</p>
                    <p className={cn('truncate text-[12px] text-muted-foreground', r.state === 'overlap' && 'text-info')}>{r.state === 'overlap' ? subLine(r) : paidTill(r)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[18px] font-semibold leading-tight tabular">{money(r.payroll ? r.payroll.net_payable : r.earned)}</p>
                    <div className="mt-1 flex justify-end">{stateBadge(r)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((c) => <span key={c} className="rounded-md bg-muted px-2 py-1 text-[11.5px] text-muted-foreground tabular">{c}</span>)}
                </div>
                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {waButton(r)}
                  {r.payroll && <Button variant="outline" size="icon" onClick={() => onOpenPayslip(r.payroll.id)} aria-label={t('wages.actions.view')}><Eye /></Button>}
                  {r.state === 'unsettled' && r.earned > 0 && (
                    <Button className="flex-1" disabled={!r.has_salary} loading={busyId === r.employee.id} onClick={() => prepare([r.employee.id])}><Calculator />{t('wages.actions.prepare')}</Button>
                  )}
                  {canPay && <Button className="flex-1" onClick={() => setSettleRow(r)}><Wallet />{t('wages.actions.settle')}</Button>}
                  {r.state === 'overlap' && r.overlaps?.[0] && <Button variant="outline" className="flex-1" onClick={() => onOpenPayslip(r.overlaps[0].id)}><Eye />{t('wages.actions.view')}</Button>}
                </div>
              </div>
            )
          }}
          empty={<EmptyState icon={Users} title={t('wages.empty.title')} description={t('wages.empty.text')} />} />
      </Card>

      <SettleDialog row={settleRow} from={range.from} to={range.to} onOpenChange={(o) => !o && setSettleRow(null)} onDone={() => refetch({ silent: true })} />
      <WhatsAppDialog open={!!waIds} onOpenChange={(o) => !o && setWaIds(null)} employeeIds={waIds || []} from={range.from} to={range.to} />
    </div>
  )
}

function SalaryPayments() {
  const { t } = useTranslation('finance')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const { data, loading, error, refetch } = useApi('/company/salary-payments', { params: { page, from: range.from || undefined, to: range.to || undefined } })
  const columns = [
    { key: 'paid_on', header: t('common:common.date'), render: (r) => fmtDate(r.paid_on) },
    { key: 'employee', header: t('common:common.employee'), render: (r) => <div><p className="font-medium">{r.employee?.name}</p><p className="text-[11px] text-muted-foreground">{r.employee?.employee_code}</p></div> },
    { key: 'method', header: t('common:common.method'), render: (r) => methodLabel(r.payment_method) },
    { key: 'period', header: t('wages.periodCol'), render: (r) => (r.payroll?.period_start ? <span className="text-[13px] tabular">{fmtDate(r.payroll.period_start, 'd MMM')} – {fmtDate(r.payroll.period_end, 'd MMM yyyy')}</span> : '—') },
    { key: 'reference', header: t('common:common.reference'), render: (r) => <span className="font-mono text-xs">{r.reference || '—'}</span> },
    { key: 'amount', header: t('common:common.amount'), align: 'right', render: (r) => <span className="font-semibold text-success">{money(r.amount)}</span> },
  ]
  return (
    <Card>
      <Toolbar><DateRange from={range.from} to={range.to} onChange={(r) => { setRange(r); setPage(1) }} /></Toolbar>
      <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={pageMeta(data)} onPage={setPage}
        renderMobile={(r) => (
          <MobileRow left={r.employee?.name}
            leftSub={`${fmtDate(r.paid_on)} · ${methodLabel(r.payment_method)}`}
            right={<span className="font-semibold text-success">{money(r.amount)}</span>}
            rightSub={r.reference && <span className="max-w-[110px] truncate font-mono text-[11px]">{r.reference}</span>} />
        )}
        empty={<EmptyState icon={Inbox} title={t('payroll.noPayments')} description={t('payroll.noPaymentsText')} />} />
    </Card>
  )
}

export default function Payroll() {
  const { t } = useTranslation('finance')
  const [preset, setPreset] = useState('thisWeek')
  const [range, setRange] = useState(() => presetRange('thisWeek'))
  const [site, setSite] = useState('')
  const [search, setSearch] = useState('')
  const [urlParams, setUrlParams] = useSearchParams()
  const tab = ['settlement', 'register', 'payments'].includes(urlParams.get('tab')) ? urlParams.get('tab') : 'settlement'
  const setTab = (v) => setUrlParams((p) => { const n = new URLSearchParams(p); n.set('tab', v); return n }, { replace: true })
  const [openId, setOpenId] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const q = useDebounced(search, 350)
  const valid = range.from && range.to && range.from <= range.to
  const span = valid ? differenceInCalendarDays(new Date(range.to), new Date(range.from)) + 1 : 0

  const params = useMemo(() => ({ from: range.from, to: range.to, site_id: site || undefined, search: q || undefined, _r: refreshKey }), [range, site, q, refreshKey])

  return (
    <div className="space-y-4 animate-fade-in sm:space-y-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-[-0.02em] sm:text-[22px]">{t('wages.title')}</h1>
          <p className="mt-1 hidden max-w-2xl text-[13.5px] text-muted-foreground sm:block">{t('wages.description')}</p>
        </div>
        {valid && <p className="hidden text-[13px] font-medium text-muted-foreground tabular sm:block">{t('wages.period', { from: fmtDate(range.from, 'd MMM'), to: fmtDate(range.to, 'd MMM yyyy') })}</p>}
      </div>

      <RangeBar preset={preset} range={range}
        onPreset={(p) => { setPreset(p); setRange(presetRange(p)) }}
        onRange={(r) => { setPreset('custom'); setRange(r) }}
        site={site} onSite={setSite} search={search} onSearch={setSearch} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
          <TabsTrigger value="settlement">{t('wages.tabs.settlement')}</TabsTrigger>
          <TabsTrigger value="register">{t('wages.tabs.register')}</TabsTrigger>
          <TabsTrigger value="payments">{t('wages.tabs.payments')}</TabsTrigger>
        </TabsList>
        <TabsContent value="settlement">
          {valid && <Settlement params={params} range={range} onOpenPayslip={setOpenId} />}
        </TabsContent>
        <TabsContent value="register">
          {valid && span <= 62
            ? <WageRegister params={params} onOpenSettlement={setOpenId} />
            : <Card className="flex items-center gap-2.5 p-4 text-[13px] text-muted-foreground"><AlertTriangle className="h-4 w-4 text-warning" />{t('wages.register.tooLong')}</Card>}
        </TabsContent>
        <TabsContent value="payments"><SalaryPayments /></TabsContent>
      </Tabs>

      <PayslipDialog payrollId={openId} open={!!openId} onOpenChange={(o) => !o && setOpenId(null)} onChanged={() => setRefreshKey((k) => k + 1)} />
    </div>
  )
}
