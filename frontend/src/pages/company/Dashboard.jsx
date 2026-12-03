import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle, ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, Building2, CalendarCheck2, CalendarX2, ChevronRight, ClipboardCheck, HandCoins,
  IndianRupee, MapPin, Receipt, RefreshCw, TrendingUp, UserCheck, UserPlus, Users, Wallet, Clock,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate, fmtTime, money, num, pct } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Avatar, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { MetricStrip, PageHeader } from '@/components/ui/page'
import { Bars, Combo } from '@/components/charts'
import MapView from '@/components/map/MapView'

/** True below the `sm` breakpoint — used to size charts/maps for phones. */
function useIsPhone() {
  const q = '(max-width: 639px)'
  const [v, setV] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setV(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return v
}

const QUICK = [
  { key: 'addWorker', to: '/employees?new=1', icon: UserPlus, tint: 'bg-blue-500/10 text-blue-600 dark:text-blue-400' },
  { key: 'attendance', to: '/attendance', icon: CalendarCheck2, tint: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  { key: 'wages', to: '/payroll', icon: Wallet, tint: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' },
  { key: 'expense', to: '/expenses', icon: Receipt, tint: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  { key: 'advance', to: '/advances', icon: HandCoins, tint: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
  { key: 'reports', to: '/reports', icon: BarChart3, tint: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
]

/** Big, thumb-friendly shortcuts to the things admins do every day. */
function QuickActions() {
  const { t } = useTranslation('dashboard')
  return (
    <section aria-label={t('quick.title')}>
      <h2 className="mb-2.5 text-[13px] font-semibold text-muted-foreground sm:hidden">{t('quick.title')}</h2>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3">
        {QUICK.map(({ key, to, icon: Icon, tint }) => (
          <Link key={key} to={to}
            className="group flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border bg-card px-1.5 py-3 text-center shadow-card transition active:scale-[0.97] sm:min-h-[96px] sm:hover:border-foreground/15 sm:hover:bg-accent/30">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', tint)}><Icon className="h-5 w-5" /></span>
            <span className="text-[12px] font-medium leading-tight">{t(`quick.${key}`)}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}

const greetingKey = () => {
  const h = new Date().getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

function SiteProfitList({ rows }) {
  const { t } = useTranslation('dashboard')
  const max = Math.max(1, ...rows.map((r) => Math.max(r.revenue, r.cost)))
  return (
    <div className="divide-y">
      {rows.map((r) => {
        const margin = r.revenue > 0 ? (r.profit / r.revenue) * 100 : null
        return (
          <Link key={r.id} to={`/sites/${r.id}`} className="block py-3 first:pt-0 last:pb-0 group">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[13px] font-medium group-hover:text-primary">{r.name}</p>
              <p className={cn('shrink-0 text-[13px] font-semibold tabular', r.profit < 0 && 'text-destructive')}>{money(r.profit, { compact: true })}</p>
            </div>
            <div className="mt-2 space-y-1">
              <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-chart-1" style={{ width: `${(r.revenue / max) * 100}%` }} /></div>
              <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-chart-4" style={{ width: `${(r.cost / max) * 100}%` }} /></div>
            </div>
            <p className="mt-1.5 flex justify-between text-[11.5px] text-muted-foreground tabular">
              <span>{t('sites.rev')} {money(r.revenue, { compact: true })} · {t('sites.cost')} {money(r.cost, { compact: true })}</span>
              <span>{margin === null ? '—' : t('sites.margin', { value: margin.toFixed(1) })}</span>
            </p>
          </Link>
        )
      })}
      <div className="flex gap-4 pt-3 text-[11.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-chart-1" />{t('sites.revenue')}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-chart-4" />{t('sites.costLabel')}</span>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { t } = useTranslation('dashboard')
  const { user } = useAuth()
  const phone = useIsPhone()
  const nav = useNavigate()
  const { data, loading, error, refetch } = useApi('/company/dashboard')
  const s = data?.stats || {}
  const first = loading && !data
  const pendingTotal = (data?.pending?.attendance || 0) + (data?.pending?.corrections || 0) + (data?.pending?.leaves || 0)

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />

  const attendanceRate = s.active_employees ? (s.present_today / s.active_employees) * 100 : 0
  const margin = s.total_revenue_mtd ? (s.net_profit_mtd / s.total_revenue_mtd) * 100 : null
  // Skip days with no records at all (weekly offs) so the chart doesn't show false zero dips
  const txLabel = (tx) => t(`tx.${tx.type}`, { site: tx.site || '', name: tx.name || '', category: tx.category ? t(`common:expenseCategory.${tx.category}`) : '', defaultValue: tx.label })
  const trend = (data?.attendance_trend || []).filter((d) => d.present + d.absent + d.half_day + d.on_leave > 0)
    .map((d) => ({ ...d, on_time: Math.max(0, d.present - d.late) }))

  return (
    <div className="space-y-5 animate-fade-in sm:space-y-6">
      <PageHeader className="mb-0 sm:mb-0"
        title={`${t(`common:greeting.${greetingKey()}`)}, ${user?.name?.split(' ')[0] || ''}`}
        description={fmtDate(new Date(), 'EEEE, d MMMM yyyy')}
        actions={
          <div className="hidden items-center gap-2 sm:flex">
            <Button variant="outline" onClick={() => refetch()} loading={loading && !!data}><RefreshCw />{t('common:actions.refresh')}</Button>
            <Button onClick={() => nav('/attendance')}><CalendarCheck2 />{t('liveAttendance')}</Button>
          </div>
        }
      />

      <QuickActions />

      {pendingTotal > 0 && (
        <Link to="/approvals" className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-card transition active:scale-[0.99] sm:p-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning"><ClipboardCheck className="h-[18px] w-[18px]" /></span>
          <span className="min-w-0 flex-1 text-[13px] leading-snug">
            <span className="block font-semibold">{t('review.title', { count: pendingTotal })}</span>
            <span className="block truncate text-muted-foreground">{t('review.detail', data.pending)}</span>
          </span>
          <span className="hidden text-[13px] font-medium text-primary sm:inline">{t('review.action')}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      )}

      <MetricStrip title={t('workforce.title')} loading={first} action={<Link to="/attendance" className="text-[12.5px] font-medium text-primary hover:underline">{t('workforce.liveBoard')}</Link>} items={[
        { label: t('workforce.total'), value: num(s.total_employees), hint: t('workforce.activeHint', { count: num(s.active_employees) }), icon: Users, onClick: () => nav('/employees') },
        { label: t('workforce.present'), value: num(s.present_today), hint: t('workforce.presentHint', { rate: attendanceRate.toFixed(0) }), icon: UserCheck, onClick: () => nav('/attendance') },
        { label: t('workforce.absent'), value: num(s.absent_today), hint: t('workforce.absentHint', { leave: num(s.on_leave_today), late: num(s.late_today) }), icon: CalendarX2, tone: s.absent_today > 0 ? 'danger' : undefined },
        { label: t('workforce.onShift'), value: num(s.currently_working), hint: t('workforce.onShiftHint'), icon: Clock },
        { label: t('workforce.wagesToday'), value: money(s.wages_today?.amount, { compact: true }), hint: s.wages_today?.estimated > 0 ? t('workforce.wagesTodayEst', { count: s.wages_today?.workers }) : t('workforce.wagesTodayHint', { count: s.wages_today?.workers || 0 }), icon: Wallet, onClick: () => nav('/payroll?tab=register') },
      ]} />

      <MetricStrip title={t('finance.title')} loading={first} action={<Link to="/reports" className="text-[12.5px] font-medium text-primary hover:underline">{t('finance.reports')}</Link>} items={[
        { label: t('finance.revenue'), value: money(s.total_revenue_mtd, { compact: true }), hint: t('finance.revenueHint'), icon: IndianRupee, onClick: () => nav('/client-payments') },
        { label: t('finance.expenses'), value: money(s.total_expenses_mtd, { compact: true }), hint: t('finance.expensesHint', { labour: money(s.labour_cost_mtd, { compact: true }), site: money(s.site_expenses_mtd, { compact: true }) }), icon: Receipt, onClick: () => nav('/expenses') },
        { label: t('finance.profit'), value: money(s.net_profit_mtd, { compact: true }), hint: margin === null ? t('finance.noRevenue') : t('finance.margin', { value: pct(margin) }), icon: TrendingUp, tone: s.net_profit_mtd < 0 ? 'danger' : 'success' },
        { label: t('finance.unpaidWages'), value: money(s.unpaid_wages, { compact: true }), hint: t('finance.unpaidWagesHint'), icon: Wallet, tone: s.unpaid_wages > 0 ? 'warning' : undefined, onClick: () => nav('/payroll') },
        { label: t('finance.advances'), value: money(s.total_advances_outstanding, { compact: true }), hint: t('finance.advancesHint'), icon: HandCoins, onClick: () => nav('/advances') },
      ]} />

      <div className="grid gap-5 sm:gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title={t('attendance.title')} description={t('attendance.description')}>
          {first ? <Skeleton className="h-[260px] w-full" /> : trend.length ? (
            <Bars data={trend} xKey="date" stacked height={phone ? 220 : 260} xFormatter={(d) => fmtDate(d, 'd MMM')}
              series={[
                { key: 'on_time', name: t('attendance.onTime'), color: 'hsl(var(--chart-1))' },
                { key: 'late', name: t('attendance.late'), color: 'hsl(var(--chart-3))' },
                { key: 'half_day', name: t('attendance.halfDay'), color: 'hsl(var(--chart-4))' },
                { key: 'on_leave', name: t('attendance.leave'), color: 'hsl(var(--chart-2))' },
                { key: 'absent', name: t('attendance.absent'), color: 'hsl(var(--chart-5))' },
              ]} />
          ) : <EmptyState icon={CalendarCheck2} title={t('attendance.empty')} />}
        </Panel>
        <Panel title={t('sites.title')} description={t('sites.description')} action={<Link to="/sites" className="text-[12.5px] font-medium text-primary hover:underline">{t('sites.all')}</Link>}>
          {first ? <Skeleton className="h-[260px] w-full" /> : data.site_profitability.length
            ? <SiteProfitList rows={data.site_profitability.slice(0, 5)} />
            : <EmptyState icon={Building2} title={t('sites.empty')} description={t('sites.emptyText')} />}
        </Panel>
      </div>

      <div className="grid gap-5 sm:gap-6 xl:grid-cols-5">
        <Panel className="xl:col-span-3" title={t('map.title')} description={t('map.description')}
          action={<Link to="/attendance?tab=map" className="text-[12.5px] font-medium text-primary hover:underline">{t('map.open')}</Link>}>
          {first ? <Skeleton className="h-[340px] w-full" /> : (
            <>
              <MapView height={phone ? 240 : 340} sites={data.sites_map}
                markers={data.live_attendance.filter((a) => a.lat).map((a) => ({
                  id: a.id, lat: a.lat, lng: a.lng, label: a.employee?.name,
                  sub: `${a.site?.name || ''} · ${t('map.in')} ${fmtTime(a.punch_in_at)}${a.punch_out_at ? ` · ${t('map.out')} ${fmtTime(a.punch_out_at)}` : ''}${a.distance_m != null ? ` · ${a.distance_m}m` : ''}`,
                  tone: a.within_fence === false ? 'danger' : a.punch_out_at ? 'primary' : 'success',
                }))} />
              <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" />{t('map.onShift')}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-600" />{t('map.completed')}</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-red-500" />{t('map.outside')}</span>
              </div>
            </>
          )}
        </Panel>
        <Panel className="xl:col-span-2" title={t('tx.title')} bodyClassName="px-0 pb-1">
          {first ? <div className="space-y-3 px-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            : data.recent_transactions.length ? (
              <ul className="divide-y">
                {data.recent_transactions.map((tx) => (
                  <li key={tx.id} className="flex items-center gap-3 px-5 py-2.5">
                    <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md border', tx.direction === 'in' ? 'text-success' : 'text-muted-foreground')}>
                      {tx.direction === 'in' ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{txLabel(tx)}</p>
                      <p className="text-[11.5px] text-muted-foreground">{fmtDate(tx.date, 'd MMM yyyy')}</p>
                    </div>
                    <span className={cn('text-[13px] font-medium tabular', tx.direction === 'in' && 'text-success')}>
                      {tx.direction === 'in' ? '+' : '−'}{money(tx.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={Receipt} title={t('tx.empty')} />}
        </Panel>
      </div>

      <div className="grid gap-5 sm:gap-6 xl:grid-cols-5">
        <Panel className="xl:col-span-3" title={t('today.title')} bodyClassName="px-0 pb-0"
          action={<Link to="/attendance" className="text-[12.5px] font-medium text-primary hover:underline">{t('today.viewAll')}</Link>}>
          {first ? <div className="space-y-3 px-5 pb-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            : data.live_attendance.length ? (
              <>
              <ul className="divide-y border-t sm:hidden">
                {data.live_attendance.slice(0, 8).map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={a.employee?.name} className="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium">{a.employee?.name}</p>
                      <p className="truncate text-[12px] text-muted-foreground tabular">
                        {a.site?.name && <>{a.site.name} · </>}{fmtTime(a.punch_in_at)} → {a.punch_out_at ? fmtTime(a.punch_out_at) : t('today.now')}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {a.within_fence === false && <AlertTriangle className="h-4 w-4 text-destructive" aria-label={t('today.outside')} />}
                      <StatusBadge status={a.punch_out_at ? a.status : 'working'} />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden max-h-[380px] overflow-auto scrollbar-thin sm:block">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-y text-[11.5px] text-muted-foreground">
                      <th className="px-5 py-2 text-left font-medium">{t('today.employee')}</th>
                      <th className="hidden px-3 py-2 text-left font-medium sm:table-cell">{t('today.site')}</th>
                      <th className="px-3 py-2 text-left font-medium">{t('today.inOut')}</th>
                      <th className="px-5 py-2 text-right font-medium">{t('today.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.live_attendance.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/40">
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={a.employee?.name} className="h-7 w-7" />
                            <div className="min-w-0"><p className="truncate text-[13px] font-medium">{a.employee?.name}</p><p className="text-[11.5px] text-muted-foreground">{a.employee?.designation}</p></div>
                          </div>
                        </td>
                        <td className="hidden max-w-[200px] truncate px-3 py-2.5 text-[13px] text-muted-foreground sm:table-cell">{a.site?.name}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular text-[13px]">{fmtTime(a.punch_in_at)} <span className="text-muted-foreground">→ {a.punch_out_at ? fmtTime(a.punch_out_at) : t('today.now')}</span></td>
                        <td className="px-5 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {a.within_fence === false && <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-label={t('today.outside')} />}
                            <StatusBadge status={a.punch_out_at ? a.status : 'working'} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            ) : <EmptyState icon={MapPin} title={t('today.empty')} description={t('today.emptyText')} />}
        </Panel>
        <Panel className="xl:col-span-2" title={t('trend.title')} description={t('trend.description')}>
          {first ? <Skeleton className="h-[300px] w-full" /> : (
            <Combo data={data.finance_trend} xKey="period" height={phone ? 240 : 300} xFormatter={(p) => fmtDate(`${p}-01`, 'MMM')}
              bars={[{ key: 'labour', name: t('trend.labour'), color: 'hsl(var(--chart-4))', stack: 'c' }, { key: 'expenses', name: t('trend.expenses'), color: 'hsl(var(--chart-3))', stack: 'c' }]}
              lines={[{ key: 'revenue', name: t('trend.revenue'), color: 'hsl(var(--chart-1))' }, { key: 'profit', name: t('trend.profit'), color: 'hsl(var(--chart-2))' }]} />
          )}
        </Panel>
      </div>
    </div>
  )
}
