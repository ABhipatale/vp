import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { endOfMonth, format, startOfMonth, startOfYear, subMonths } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, FileSpreadsheet, FileText, HandCoins, Info, Landmark, Receipt, Scale, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { downloadFile, errorMessage } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { cn, money } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { DataTable } from '@/components/ui/table'
import { MetricStrip } from '@/components/ui/page'
import { EmptyState, ErrorState } from '@/components/ui/misc'

const ymd = (d) => format(d, 'yyyy-MM-dd')

function presets() {
  const now = new Date()
  const lm = subMonths(now, 1)
  return [
    { key: 'thisMonth', from: ymd(startOfMonth(now)), to: ymd(now) },
    { key: 'lastMonth', from: ymd(startOfMonth(lm)), to: ymd(endOfMonth(lm)) },
    { key: 'last3', from: ymd(startOfMonth(subMonths(now, 2))), to: ymd(now) },
    { key: 'thisYear', from: ymd(startOfYear(now)), to: ymd(now) },
  ]
}

function allPresets() {
  return [{ key: 'all', from: '', to: '' }, ...presets()]
}

/** Net balance cell: green when the client has paid more than the site has cost in cash, red otherwise. */
const Net = ({ v, className }) => (
  <span className={cn('font-semibold tabular', v < 0 ? 'text-destructive' : 'text-success', className)}>{money(v)}</span>
)

/**
 * Site-wise wages & cash balance (साइटनिहाय पगार व शिल्लक):
 * client received − wages paid − उचल − site expenses = net balance.
 */
export default function SiteCashSummary() {
  const { t } = useTranslation('workforce')
  const nav = useNavigate()
  const ranges = useMemo(allPresets, [])
  // Default: from the start of each site until today — "how much has this site paid and received so far"
  const [preset, setPreset] = useState('all')
  const [range, setRange] = useState({ from: '', to: '' })
  const [exporting, setExporting] = useState(null)
  const { data, loading, error, refetch } = useApi('/company/site-cashflow', { params: { from: range.from || undefined, to: range.to || undefined } })
  const tot = data?.totals || {}
  const rows = data?.rows || []

  const choose = (p) => { setPreset(p.key); setRange({ from: p.from, to: p.to }) }
  const exportAs = async (fmt) => {
    setExporting(fmt)
    try {
      await downloadFile('/company/reports/site-cash', { from: range.from || '2000-01-01', to: range.to || ymd(new Date()), export: fmt }, `site-cash.${fmt}`)
    } catch (e) { toast.error(errorMessage(e)) } finally { setExporting(null) }
  }

  const columns = [
    { key: 'site', header: t('cash.site'), render: (r) => (
      <button onClick={() => nav(`/sites/${r.site.id}`)} className="text-left">
        <p className="font-medium hover:text-primary">{r.site.name}</p>
        <p className="text-[11.5px] text-muted-foreground">{r.site.client_name || '—'}</p>
      </button>
    ) },
    { key: 'received', header: t('cash.received'), align: 'right', render: (r) => <span className="font-medium text-success">{money(r.received)}</span> },
    { key: 'wages_paid', header: t('cash.wagesPaid'), align: 'right', render: (r) => (
      <div><p>{money(r.wages_paid)}</p>{r.workers_paid > 0 && <p className="text-[11px] text-muted-foreground">{t('cash.workers', { count: r.workers_paid })}</p>}</div>
    ) },
    { key: 'advances', header: t('cash.advances'), align: 'right', render: (r) => money(r.advances) },
    { key: 'expenses', header: t('cash.expenses'), align: 'right', render: (r) => money(r.expenses) },
    { key: 'net_balance', header: t('cash.net'), align: 'right', render: (r) => <Net v={r.net_balance} /> },
    { key: 'wages_unpaid', header: t('cash.unpaid'), align: 'right', render: (r) => (r.wages_unpaid > 0 ? <span className="text-warning">{money(r.wages_unpaid)}</span> : <span className="text-muted-foreground">—</span>) },
  ]

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:pb-0">
            {ranges.map((p) => (
              <button key={p.key} onClick={() => choose(p)}
                className={cn('shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition',
                  preset === p.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
                {t(`cash.presets.${p.key}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={range.from} onChange={(e) => { setPreset('custom'); setRange({ ...range, from: e.target.value }) }} className="w-[9.5rem]" aria-label={t('common:common.from')} />
            <span className="text-xs text-muted-foreground">{t('common:common.to')}</span>
            <Input type="date" value={range.to} onChange={(e) => { setPreset('custom'); setRange({ ...range, to: e.target.value }) }} className="w-[9.5rem]" aria-label={t('common:common.to')} />
            <Button variant="outline" size="sm" loading={exporting === 'xlsx'} onClick={() => exportAs('xlsx')}><FileSpreadsheet />{t('common:actions.exportExcel')}</Button>
            <Button variant="outline" size="sm" loading={exporting === 'pdf'} onClick={() => exportAs('pdf')}><FileText />{t('common:actions.exportPdf')}</Button>
          </div>
        </div>
      </Card>

      <MetricStrip loading={loading && !data} items={[
        { label: t('cash.received'), value: money(tot.received, { compact: true }), hint: t('cash.receivedHint'), icon: ArrowDownLeft, tone: 'success' },
        { label: t('cash.wagesPaid'), value: money(tot.wages_paid, { compact: true }), hint: t('cash.wagesPaidHint'), icon: Wallet },
        { label: t('cash.advances'), value: money(tot.advances, { compact: true }), hint: t('cash.advancesHint'), icon: HandCoins },
        { label: t('cash.expenses'), value: money(tot.expenses, { compact: true }), hint: t('cash.expensesHint'), icon: Receipt },
        { label: t('cash.net'), value: money(tot.net_balance, { compact: true }), hint: t('cash.netHint'), icon: Scale, tone: tot.net_balance < 0 ? 'danger' : 'success' },
      ]} />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-1 border-b px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[14px] font-semibold">{t('cash.title')}</p>
          {tot.wages_unpaid > 0 && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-warning"><ArrowUpRight className="h-3.5 w-3.5" />{t('cash.unpaidTotal', { amount: money(tot.wages_unpaid) })}</p>
          )}
        </div>
        {error && !data ? <div className="p-5"><ErrorState message={error} onRetry={refetch} /></div> : (
          <DataTable columns={columns} rows={rows} loading={loading} rowKey="site_id"
            empty={<EmptyState icon={Landmark} title={t('cash.empty')} />}
            renderMobile={(r) => (
              <div onClick={() => nav(`/sites/${r.site.id}`)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.site.name}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">{r.site.client_name || '—'}</p>
                  </div>
                  <Net v={r.net_balance} className="text-[15px]" />
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px]">
                  <span className="text-muted-foreground">{t('cash.received')}</span><span className="text-right tabular text-success">{money(r.received)}</span>
                  <span className="text-muted-foreground">{t('cash.wagesPaid')}</span><span className="text-right tabular">− {money(r.wages_paid)}</span>
                  <span className="text-muted-foreground">{t('cash.advances')}</span><span className="text-right tabular">− {money(r.advances)}</span>
                  <span className="text-muted-foreground">{t('cash.expenses')}</span><span className="text-right tabular">− {money(r.expenses)}</span>
                  {r.wages_unpaid > 0 && (<><span className="text-warning">{t('cash.unpaid')}</span><span className="text-right tabular text-warning">{money(r.wages_unpaid)}</span></>)}
                </div>
              </div>
            )} />
        )}
        {rows.length > 0 && (
          <div className="grid gap-1 border-t bg-muted/30 px-5 py-3.5 text-[13px] sm:grid-cols-[1fr_auto] sm:items-center">
            <span className="font-semibold">{t('common:common.total')}</span>
            <span className="tabular text-muted-foreground">
              <span className="text-success">{money(tot.received)}</span> − {money(tot.wages_paid)} − {money(tot.advances)} − {money(tot.expenses)} = <Net v={tot.net_balance} />
            </span>
          </div>
        )}
      </Card>

      <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t('cash.note')}
      </p>
    </div>
  )
}
