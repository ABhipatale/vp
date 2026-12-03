import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart3, CalendarCheck2, Download, FileSpreadsheet, FileText, HandCoins, IndianRupee, MapPinned, TrendingUp, Trophy, Wallet, Landmark } from 'lucide-react'
import { toast } from 'sonner'
import { useApi } from '@/hooks/useApi'
import { downloadFile, errorMessage } from '@/lib/api'
import { cn, fmtDate, money, monthStart, num, pct, today, thisMonth } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { StatCard } from '@/components/ui/page'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table'
import { Segmented } from '@/components/ui/tabs'
import { Bars, Combo, Donut, Legendish } from '@/components/charts'
import { CATEGORY_COLORS, DateRange, MonthPicker, categoryLabel, useLookups } from './components/finance/shared'

const REPORTS = [
  { key: 'attendance', icon: CalendarCheck2, filters: ['range', 'site', 'employee'] },
  { key: 'payroll', icon: Wallet, filters: ['range', 'employee'] },
  { key: 'sites', icon: MapPinned, filters: ['range', 'site'] },
  { key: 'performance', icon: Trophy, filters: ['range'] },
  { key: 'financial', icon: TrendingUp, filters: ['range', 'group'] },
  { key: 'site-cash', icon: Landmark, filters: ['range', 'site'] },
  { key: 'advances', icon: HandCoins, filters: [] },
]

const slug = (v) => String(v).toLowerCase().replace(/\s+/g, '_')

function useCellFormatter() {
  const { t } = useTranslation('finance')
  return (col, v) => {
    if (v === null || v === undefined || v === '') return '—'
    if (col.money) return money(v)
    if (col.percent) return pct(v)
    if (col.type === 'number') return num(v, 1)
    // Backend sends English enum labels for these columns — translate on the client
    if (col.key === 'status') return t(`common:status.${slug(v)}`, { defaultValue: v })
    if (col.key === 'wage_type') return t(`reports.wage.${slug(v)}`, { defaultValue: v })
    if (col.key === 'period' && /^\d{4}-\d{2}$/.test(v)) return fmtDate(`${v}-01`, 'MMM yyyy')
    return v
  }
}

function SummaryCards({ type, report, loading }) {
  const { t } = useTranslation('finance')
  const tot = report?.totals || {}
  const c = (k) => t(`reports.cards.${k}`)
  const cards = {
    attendance: [
      [c('presentDays'), num(tot.present), CalendarCheck2], [c('late'), num(tot.late), CalendarCheck2],
      [c('absent'), num(tot.absent), CalendarCheck2, tot.absent > 0 ? 'danger' : undefined], [c('hours'), num(tot.hours), CalendarCheck2, undefined, t('reports.cards.otHint', { hours: num(tot.overtime_hours) })],
    ],
    payroll: [
      [c('gross'), money(tot.gross, { compact: true }), IndianRupee], [c('deductions'), money((tot.advance || 0) + (tot.other || 0), { compact: true }), HandCoins],
      [c('net'), money(tot.net, { compact: true }), Wallet], [c('outstanding'), money(tot.outstanding, { compact: true }), Wallet, undefined, t('reports.cards.paidHint', { amount: money(tot.paid, { compact: true }) })],
    ],
    sites: [
      [c('revenue'), money(tot.revenue, { compact: true }), IndianRupee], [c('totalCost'), money(tot.total_cost, { compact: true }), IndianRupee, undefined, t('reports.cards.labourHint', { amount: money(tot.labour, { compact: true }) })],
      [c('profit'), money(tot.profit, { compact: true }), TrendingUp, tot.profit < 0 ? 'danger' : undefined, t('reports.cards.marginHint', { value: pct(tot.margin) })], [c('receivable'), money(tot.receivable, { compact: true }), IndianRupee],
    ],
    financial: report?.cashflow ? [
      [c('receipts'), money(report.cashflow.client_receipts, { compact: true }), IndianRupee], [c('salaries'), money(report.cashflow.salaries_paid, { compact: true }), Wallet],
      [c('advExp'), money(report.cashflow.advances_given + report.cashflow.site_expenses, { compact: true }), HandCoins],
      [c('netCash'), money(report.cashflow.net_cash, { compact: true }), TrendingUp, report.cashflow.net_cash < 0 ? 'danger' : undefined, t('reports.cards.plHint', { amount: money(tot.profit, { compact: true }) })],
    ] : [],
    advances: [
      [c('given'), money(tot.given, { compact: true }), HandCoins], [c('recovered'), money(tot.recovered, { compact: true }), HandCoins],
      [c('outstanding'), money(tot.balance, { compact: true }), HandCoins], [c('advances'), num(tot.count), HandCoins],
    ],
    performance: (() => {
      const rows = report?.rows || []
      const avg = (k) => { const v = rows.map((r) => r[k]).filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
      return [
        [c('avgAttendance'), pct(avg('attendance_rate')), Trophy], [c('avgPunctuality'), pct(avg('punctuality')), Trophy],
        [c('geofence'), pct(avg('geofence_compliance')), MapPinned], [c('lateArrivals'), num(rows.reduce((a, r) => a + (r.late_count || 0), 0)), CalendarCheck2],
      ]
    })(),
  }[type] || []
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {cards.map(([label, value, icon, tone, hint]) => <StatCard key={label} label={label} value={value} icon={icon} tone={tone} hint={hint} loading={loading} />)}
    </div>
  )
}

function ReportChart({ type, report }) {
  const { t } = useTranslation('finance')
  const rows = report?.rows || []
  if (!rows.length) return null
  const short = (n) => (n || '').split(' ').slice(0, 2).join(' ')
  const top = (k, n = 12) => [...rows].sort((a, b) => (b[k] || 0) - (a[k] || 0)).slice(0, n).map((r) => ({ ...r, label: short(r.name) }))
  const s = (k) => t(`reports.series.${k}`)

  if (type === 'financial') {
    const cats = (report.expense_categories || []).map((c) => ({ name: categoryLabel(c.category), value: Number(c.total), color: CATEGORY_COLORS[c.category] }))
    const xf = (p) => (/^\d{4}-\d{2}$/.test(p) ? fmtDate(`${p}-01`, 'MMM yy') : /^\d{4}-\d{2}-\d{2}$/.test(p) ? fmtDate(p, 'dd MMM') : p)
    return (
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title={t('reports.charts.revVsCost')} description={t('reports.charts.revVsCostText')}>
          <Combo data={rows} xKey="period" xFormatter={xf}
            bars={[{ key: 'labour', name: s('labour'), color: 'hsl(var(--chart-4))', stack: 'c' }, { key: 'expenses', name: s('expenses'), color: 'hsl(var(--chart-3))', stack: 'c' }]}
            lines={[{ key: 'revenue', name: s('revenue'), color: 'hsl(var(--chart-1))' }, { key: 'profit', name: s('profit'), color: 'hsl(var(--chart-2))' }]} />
        </Panel>
        <Panel title={t('reports.charts.categories')}>
          {cats.length ? <div className="space-y-4"><Donut data={cats} money height={200} /><Legendish items={cats.map((c) => ({ ...c, display: money(c.value) }))} /></div> : <EmptyState icon={BarChart3} title={t('reports.noExpenses')} />}
        </Panel>
      </div>
    )
  }

  const cfg = {
    attendance: { title: t('reports.charts.attendance'), data: top('present'), series: [{ key: 'present', name: s('present') }, { key: 'late', name: s('late'), color: 'hsl(var(--chart-3))' }, { key: 'half_day', name: s('halfDay'), color: 'hsl(var(--chart-4))' }, { key: 'absent', name: s('absent'), color: 'hsl(var(--chart-5))' }], stacked: true },
    payroll: { title: t('reports.charts.payroll'), data: top('gross'), series: [{ key: 'gross', name: s('gross') }, { key: 'net', name: s('net'), color: 'hsl(var(--chart-2))' }], money: true },
    sites: { title: t('reports.charts.sites'), data: rows.map((r) => ({ ...r, label: r.name })), series: [{ key: 'revenue', name: s('revenue'), color: 'hsl(var(--chart-1))' }, { key: 'total_cost', name: s('cost'), color: 'hsl(var(--chart-4))' }, { key: 'profit', name: s('profit'), color: 'hsl(var(--chart-2))' }], money: true },
    performance: { title: t('reports.charts.performance'), data: top('attendance_rate'), series: [{ key: 'attendance_rate', name: s('attendancePct') }, { key: 'punctuality', name: s('onTimePct'), color: 'hsl(var(--chart-2))' }] },
    advances: { title: t('reports.charts.advances'), data: top('balance').filter((r) => r.balance > 0), series: [{ key: 'balance', name: s('outstanding'), color: 'hsl(var(--chart-3))' }], money: true },
  }[type]
  if (!cfg?.data?.length) return null
  return (
    <Panel title={cfg.title} description={cfg.data.length < rows.length ? t('reports.topOf', { shown: cfg.data.length, total: rows.length }) : undefined}>
      <Bars data={cfg.data} xKey="label" series={cfg.series} money={cfg.money} stacked={cfg.stacked} height={280} />
    </Panel>
  )
}

function ReportTable({ report, type }) {
  const { t } = useTranslation('finance')
  const fmtCell = useCellFormatter()
  const { columns = [], rows = [], totals } = report || {}
  if (!rows.length) return <EmptyState icon={BarChart3} title={t('reports.noData')} description={t('reports.noDataText')} />
  const label = (c) => t(`reports.columns.${type === 'sites' && c.key === 'name' ? 'site' : c.key}`, { defaultValue: c.label })
  return (
    <Table>
      <THead><tr>{columns.map((c) => <TH key={c.key} className={cn(c.type === 'number' && 'text-right')}>{label(c)}</TH>)}</tr></THead>
      <TBody>
        {rows.map((r, i) => (
          <TR key={i}>{columns.map((c, j) => (
            <TD key={c.key} className={cn(c.type === 'number' && 'text-right tabular', j < 2 && 'font-medium', c.key === 'profit' && r.profit < 0 && 'text-destructive')}>{fmtCell(c, r[c.key])}</TD>
          ))}</TR>
        ))}
        {totals && (
          <tr className="border-t-2 border-primary/30 bg-primary/[0.04] font-semibold">
            {columns.map((c, i) => <TD key={c.key} className={cn(c.type === 'number' && 'text-right tabular')}>{i === 0 ? t('common:common.total') : totals[c.key] !== undefined ? fmtCell(c, totals[c.key]) : ''}</TD>)}
          </tr>
        )}
      </TBody>
    </Table>
  )
}

export default function Reports() {
  const { t } = useTranslation('finance')
  const lookups = useLookups()
  const [type, setType] = useState('attendance')
  const [f, setF] = useState({ from: monthStart(), to: today(), month: thisMonth(), site_id: '', employee_id: '', group: 'month' })
  const [exporting, setExporting] = useState(null)
  const meta = REPORTS.find((r) => r.key === type)
  const has = (k) => meta.filters.includes(k)

  const params = {
    ...(has('range') ? { from: f.from, to: f.to } : {}),
    ...(has('month') ? { month: f.month } : {}),
    ...(has('site') && f.site_id ? { site_id: f.site_id } : {}),
    ...(has('employee') && f.employee_id ? { employee_id: f.employee_id } : {}),
    ...(has('group') ? { group: f.group } : {}),
  }
  // Tag responses with their report type so a stale report is never shown under another tab
  const { data: raw, loading, error, refetch } = useApi(`/company/reports/${type}`, { params, transform: (d) => ({ ...d, __type: type }) })
  const report = raw?.__type === type ? raw : null

  const subtitle = has('month') ? fmtDate(`${f.month}-01`, 'MMMM yyyy')
    : has('range') ? `${fmtDate(f.from)} – ${fmtDate(f.to)}` : t('reports.allTime')

  const exportAs = async (fmt) => {
    setExporting(fmt)
    try {
      await downloadFile(`/company/reports/${type}`, { ...params, export: fmt }, `${type}-report.${fmt}`)
      toast.success(t('reports.downloaded', { format: fmt === 'xlsx' ? 'Excel' : 'PDF' }))
    } catch (e) {
      toast.error(errorMessage(e, t('reports.exportFailed')))
    } finally {
      setExporting(null)
    }
  }

  const presets = [['thisMonth', monthStart(), today()], ['last30', today(-29), today()], ['last90', today(-89), today()]]
  const activePreset = presets.find(([, a, b]) => f.from === a && f.to === b)?.[0]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-[-0.02em] sm:text-[22px]">{t('reports.title')}</h1>
          <p className="mt-1 max-w-2xl text-[13.5px] text-muted-foreground">{t('reports.description')}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="outline" onClick={() => exportAs('xlsx')} loading={exporting === 'xlsx'} disabled={!report?.rows?.length}><FileSpreadsheet />Excel</Button>
          <Button variant="outline" onClick={() => exportAs('pdf')} loading={exporting === 'pdf'} disabled={!report?.rows?.length}><FileText />PDF</Button>
        </div>
      </div>

      {/* Report picker: scrolling chips on phones, cards from sm up */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-thin sm:hidden">
        {REPORTS.map(({ key, icon: Icon }) => (
          <button key={key} onClick={() => setType(key)}
            className={cn('flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-[13px] font-medium shadow-card transition',
              type === key ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground')}>
            <Icon className="h-3.5 w-3.5" />{t(`reports.types.${key}.label`)}
          </button>
        ))}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-3 xl:grid-cols-6">
        {REPORTS.map(({ key, icon: Icon }) => (
          <button key={key} onClick={() => setType(key)}
            className={cn('group rounded-xl border bg-card p-3.5 text-left shadow-card transition hover:border-foreground/15',
              type === key && 'border-primary/60 ring-2 ring-primary/15')}>
            <div className={cn('mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition', type === key && 'bg-primary text-primary-foreground')}><Icon className="h-4 w-4" /></div>
            <p className="text-[13px] font-semibold">{t(`reports.types.${key}.label`)}</p>
            <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{t(`reports.types.${key}.desc`)}</p>
          </button>
        ))}
      </div>

      {meta.filters.length > 0 && (
        <Card className="flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4">
          {has('range') && <DateRange from={f.from} to={f.to} onChange={(r) => setF({ ...f, ...r })} />}
          {has('month') && <MonthPicker value={f.month} onChange={(month) => setF({ ...f, month })} />}
          {has('site') && (
            <Select value={f.site_id} onChange={(e) => setF({ ...f, site_id: e.target.value })} placeholder={t('common:common.allSites')} className="sm:w-52">
              {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          )}
          {has('employee') && (
            <Select value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })} placeholder={t('common:common.allEmployees')} className="sm:w-52">
              {lookups.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          )}
          {has('group') && <Segmented value={f.group} onChange={(group) => setF({ ...f, group })} options={['day', 'week', 'month'].map((g) => ({ value: g, label: t(`reports.group.${g}`) }))} className="self-start" />}
          {has('range') && (
            <div className="flex flex-wrap gap-1 sm:ml-auto">
              {presets.map(([k, a, b]) => (
                <Button key={k} size="sm" variant={activePreset === k ? 'soft' : 'ghost'} onClick={() => setF({ ...f, from: a, to: b })}>{t(`reports.presets.${k}`)}</Button>
              ))}
            </div>
          )}
        </Card>
      )}

      {error && !report ? <ErrorState message={error} onRetry={refetch} /> : (
        <>
          <SummaryCards type={type} report={report} loading={loading && !report} />
          {loading && !report ? <Skeleton className="h-[320px] w-full rounded-xl" /> : <ReportChart type={type} report={report} />}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b p-4 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">{t(`reports.types.${type}.title`)}</p>
                <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
              </div>
              <Button variant="ghost" size="sm" className="shrink-0" onClick={() => exportAs('xlsx')} disabled={!report?.rows?.length || !!exporting}><Download />{t('common:actions.download')}</Button>
            </div>
            {loading && !report ? <div className="space-y-2 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
              : <div className={cn(loading && 'opacity-60 transition-opacity')}><ReportTable report={report} type={type} /></div>}
          </Card>
        </>
      )}
    </div>
  )
}
