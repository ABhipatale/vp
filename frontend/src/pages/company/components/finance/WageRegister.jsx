import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileSpreadsheet, FileText, Lock, Pencil, Users } from 'lucide-react'
import { toast } from 'sonner'
import { downloadFile, errorMessage } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { Avatar } from '@/components/ui/misc'
import DayEditDialog from './DayEditDialog'

// Cell code → style
const MARK = {
  P: 'bg-success/10 text-success',
  '½': 'bg-info/10 text-info',
  A: 'bg-destructive/10 text-destructive',
  L: 'bg-purple-500/10 text-purple-700 dark:text-purple-300',
  H: 'bg-muted text-muted-foreground',
  W: 'bg-primary/10 text-primary',
  '?': 'bg-warning/10 text-warning',
}
const LEGEND = [['P', 'P'], ['½', 'H2'], ['A', 'A'], ['L', 'L'], ['H', 'H'], ['W', 'W'], ['?', 'Q']]

function cellMark(c) {
  if (!c) return null
  if (c.status === 'working') return 'W'
  if (c.approval === 'pending') return '?'
  if (c.fraction >= 1) return 'P'
  if (c.fraction > 0) return '½'
  if (c.status === 'on_leave') return 'L'
  if (c.status === 'holiday') return 'H'
  return 'A'
}

/** हजेरी पत्रक: workers × dates grid. */
export default function WageRegister({ params, onOpenSettlement }) {
  const { t } = useTranslation('finance')
  const { data, loading, error, refetch } = useApi('/company/wages/register', { params })
  // Finalized settlements overlapping the range: their days are locked for editing
  const { data: settlements } = useApi('/company/payroll', { params: { from: params.from, to: params.to } })
  const [day, setDay] = useState(null)
  const [legendOpen, setLegendOpen] = useState(false)
  const todayStr = new Date().toISOString().slice(0, 10)

  const locks = useMemo(() => {
    const map = {}
    for (const p of settlements?.data || []) {
      if (p.status === 'draft') continue
      ;(map[p.employee_id] ||= []).push({ id: p.id, from: String(p.period_start).slice(0, 10), to: String(p.period_end).slice(0, 10), status: p.status })
    }
    return map
  }, [settlements])
  const lockFor = (employeeId, date) => (locks[employeeId] || []).find((l) => l.from <= date && date <= l.to)

  const exportAs = async (type) => {
    try { await downloadFile('/company/wages/register', { ...params, export: type }, `hajari-register.${type}`) } catch (e) { toast.error(errorMessage(e)) }
  }

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />

  const dates = data?.dates || []
  const rows = data?.rows || []

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">{t('wages.register.title')}</p>
          <p className="text-[12.5px] text-muted-foreground">
            {data ? t('wages.register.subtitle', { from: fmtDate(data.from, 'd MMM'), to: fmtDate(data.to, 'd MMM yyyy'), count: rows.length }) : t('common:common.loading')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="outline" size="sm" onClick={() => exportAs('xlsx')} disabled={!rows.length}><FileSpreadsheet />{t('common:actions.exportExcel')}</Button>
          <Button variant="outline" size="sm" onClick={() => exportAs('pdf')} disabled={!rows.length}><FileText />{t('common:actions.exportPdf')}</Button>
        </div>
      </div>

      {/* Legend: collapsed on phones */}
      <button type="button" onClick={() => setLegendOpen((o) => !o)} className="flex min-h-10 w-full items-center justify-between border-b bg-muted/20 px-4 text-[12px] font-medium text-muted-foreground sm:hidden" aria-expanded={legendOpen}>
        <span>{t('wages.register.legendToggle')}</span><span className="text-[11px] font-normal">{legendOpen ? '▲' : '▼'}</span>
      </button>
      <div className={cn('flex-wrap gap-x-3 gap-y-1.5 border-b bg-muted/20 px-4 py-2.5 text-[11.5px] text-muted-foreground sm:flex sm:px-5', legendOpen ? 'flex' : 'hidden')}>
        {LEGEND.map(([code, key]) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className={cn('flex h-5 w-5 items-center justify-center rounded text-[10.5px] font-semibold', MARK[code])}>{code}</span>{t(`wages.register.legend.${key}`)}
          </span>
        ))}
        <span className="flex items-center gap-1.5"><span className="h-5 w-5 rounded bg-muted/80 ring-1 ring-inset ring-border" />{t('wages.register.legend.off')}</span>
        <span className="flex items-center gap-1.5"><span className="relative h-5 w-5 rounded bg-muted"><span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-warning ring-2 ring-card" /></span>{t('wages.register.legend.ot')}</span>
        <span className="flex items-center gap-1.5"><Pencil className="h-3.5 w-3.5" />{t('wages.register.legend.custom')}</span>
        <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" />{t('wages.register.legend.locked')}</span>
        <span className="w-full text-[11px] sm:w-auto sm:ml-auto">{t('wages.register.tapHint')}</span>
      </div>

      {loading && !data ? (
        <div className="space-y-2 p-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : !rows.length ? (
        <EmptyState icon={Users} title={t('wages.register.empty')} />
      ) : (
        <div className={cn('relative max-h-[70vh] overflow-auto scrollbar-thin', loading && 'opacity-60')}>
          <table className="w-max min-w-full border-separate border-spacing-0 text-[12.5px]">
            <thead className="sticky top-0 z-20">
              <tr className="text-muted-foreground">
                <th className="sticky left-0 z-30 min-w-[168px] whitespace-nowrap border-b border-r bg-card px-3 py-2 text-left text-[11.5px] font-medium sm:min-w-[220px] sm:px-4">{t('wages.register.worker')}</th>
                {dates.map((d) => (
                  <th key={d.date} className={cn('w-12 min-w-[48px] border-b bg-card px-1 py-1.5 text-center font-medium', d.weekly_off && 'bg-muted')}>
                    <span className="block text-[13px] font-semibold text-foreground tabular">{fmtDate(d.date, 'd')}</span>
                    <span className="block text-[10.5px]">{fmtDate(d.date, 'EEE')}</span>
                  </th>
                ))}
                <th className="w-full border-b bg-card" aria-hidden="true" />
                <th className="border-b border-l bg-card px-3 py-2 text-right text-[11.5px] font-medium">{t('wages.register.days')}</th>
                <th className="whitespace-nowrap border-b bg-card px-3 py-2 text-right text-[11.5px] font-medium">{t('wages.register.ot')}</th>
                <th className="whitespace-nowrap border-b bg-card px-4 py-2 text-right text-[11.5px] font-medium">{t('wages.register.earned')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee.id} className="group">
                  <td className="sticky left-0 z-10 border-b border-r bg-card px-3 py-2 group-hover:bg-muted sm:px-4">
                    <div className="flex items-center gap-2">
                      <Avatar name={r.employee.name} className="hidden h-7 w-7 sm:flex" />
                      <div className="min-w-0">
                        <p className="max-w-[140px] truncate font-medium sm:max-w-[160px]">{r.employee.name}</p>
                        <p className="text-[11px] text-muted-foreground tabular">{money(r.rate)}{t('common:common.perDay')}</p>
                      </div>
                    </div>
                  </td>
                  {dates.map((d) => {
                    const c = r.days?.[d.date]
                    const mark = cellMark(c)
                    const future = d.date > todayStr
                    const lock = lockFor(r.employee.id, d.date)
                    return (
                      <td key={d.date} className={cn('border-b p-0 text-center align-middle group-hover:bg-muted/50', d.weekly_off && 'bg-muted/60')}>
                        <button type="button" disabled={future}
                          onClick={() => setDay({ employee: r.employee, rate: r.rate, date: d.date, cell: c, lock })}
                          aria-label={`${r.employee.name}, ${fmtDate(d.date, 'd MMM')}${c ? `, ${t(`common:status.${c.status}`, { defaultValue: c.status })}` : ''}`}
                          title={c ? `${fmtDate(d.date, 'd MMM')} · ${t(`common:status.${c.status}`, { defaultValue: c.status })}${c.amount ? ` · ${money(c.amount)}` : ''}${c.wage_note ? ` · ${c.wage_note}` : ''}` : undefined}
                          className={cn('relative flex h-[52px] w-full min-w-[48px] flex-col items-center justify-center gap-0.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            future ? 'cursor-default opacity-40' : 'hover:bg-primary/10 active:bg-primary/15')}>
                          {mark ? (
                            <>
                              <span className={cn('relative flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-semibold', MARK[mark])}>
                                {mark}
                                {c.overtime_amount > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-card" aria-label="OT" />}
                              </span>
                              <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground tabular">
                                {c.wage_override != null && <Pencil className="h-2.5 w-2.5 text-primary" />}
                                {lock && <Lock className="h-2.5 w-2.5" />}
                                {c.amount > 0 ? num(c.amount, 0) : ' '}
                              </span>
                            </>
                          ) : <span className="text-muted-foreground/40">{lock ? <Lock className="h-3 w-3" /> : '·'}</span>}
                        </button>
                      </td>
                    )
                  })}
                  <td className="border-b group-hover:bg-muted/50" aria-hidden="true" />
                  <td className="border-b border-l px-3 py-2 text-right font-medium tabular group-hover:bg-muted/50">{num(r.totals.days, 1)}</td>
                  <td className="border-b px-3 py-2 text-right tabular text-muted-foreground group-hover:bg-muted/50">{num(r.totals.ot_hours, 1)}</td>
                  <td className="border-b px-3 py-2 text-right font-semibold tabular group-hover:bg-muted/50">{money(r.totals.earned)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 z-20">
              <tr className="bg-muted/80 backdrop-blur">
                <td className="sticky left-0 z-30 border-r border-t bg-muted px-3 py-2 font-semibold sm:px-4">{t('wages.register.total')}</td>
                {dates.map((d) => (
                  <td key={d.date} className="border-t px-1 py-1.5 text-center">
                    <span className="block text-[11.5px] font-semibold tabular">{d.present}</span>
                    <span className="block text-[10px] text-muted-foreground tabular">{d.amount > 0 ? num(d.amount / 1000, 1) + 'k' : '—'}</span>
                  </td>
                ))}
                <td className="border-t" aria-hidden="true" />
                <td className="border-l border-t px-3 py-2 text-right font-semibold tabular">{num(data.totals.man_days, 1)}</td>
                <td className="border-t px-3 py-2 text-right tabular">{num(data.totals.ot_hours, 1)}</td>
                <td className="border-t px-3 py-2 text-right font-semibold tabular text-primary">{money(data.totals.earned)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <DayEditDialog day={day} open={!!day} onOpenChange={(o) => !o && setDay(null)} onSaved={() => refetch({ silent: true })}
        onOpenSettlement={(id) => { setDay(null); onOpenSettlement?.(id) }} />
    </Card>
  )
}
