import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Activity, Building2, CreditCard, IndianRupee, MapPinned, PauseCircle, Plus, RefreshCw, Sparkles, Users } from 'lucide-react'
import { useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { ago, fmtDate, money, num, titleCase } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Avatar, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { MetricStrip, PageHeader } from '@/components/ui/page'
import { Combo, Donut, Legendish } from '@/components/charts'
import { CompanyDialog } from './components/dialogs'

export default function PlatformDashboard() {
  const { t } = useTranslation('platform')
  const nav = useNavigate()
  const { data, loading, error, refetch } = useApi('/platform/dashboard')
  const [creating, setCreating] = useState(false)
  const s = data?.stats || {}
  const L = loading && !data

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />

  const planTotal = (data?.plan_mix || []).reduce((a, p) => a + p.value, 0)

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title={t('dashboard.title')} description={t('dashboard.description', { date: fmtDate(new Date(), 'EEEE, d MMM yyyy') })}
        actions={<>
          <Button variant="outline" onClick={() => refetch()} loading={loading && !!data}><RefreshCw />{t('common:actions.refresh')}</Button>
          <Button onClick={() => setCreating(true)}><Plus />{t('dashboard.newCompany')}</Button>
        </>} />

      <MetricStrip title={t('dashboard.tenants')} loading={L} items={[
        { label: t('dashboard.totalCompanies'), value: num(s.total_companies), hint: t('dashboard.activeHint', { count: num(s.active_companies) }), icon: Building2, onClick: () => nav('/platform/companies') },
        { label: t('dashboard.suspended'), value: num(s.suspended_companies), hint: t('dashboard.inactiveHint', { count: num(s.inactive_companies) }), icon: PauseCircle, tone: s.suspended_companies > 0 ? 'danger' : undefined, onClick: () => nav('/platform/companies?status=suspended') },
        { label: t('dashboard.employees'), value: num(s.total_employees), hint: t('dashboard.punchedHint', { count: num(s.attendance_today) }), icon: Users },
        { label: t('dashboard.sites'), value: num(s.total_sites), hint: t('dashboard.sitesHint'), icon: MapPinned },
      ]} />

      <MetricStrip title={t('dashboard.revenueTitle')} loading={L} items={[
        { label: t('dashboard.mrr'), value: money(s.mrr, { decimals: 0 }), hint: t('dashboard.mrrHint'), icon: IndianRupee },
        { label: t('dashboard.revenueMonth'), value: money(s.revenue_this_month, { decimals: 0 }), hint: t('dashboard.revenueMonthHint'), icon: CreditCard, onClick: () => nav('/platform/subscriptions') },
        { label: t('dashboard.trials'), value: num(s.trials), hint: t('dashboard.trialsHint'), icon: Sparkles },
      ]} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="min-w-0 xl:col-span-2" title={t('dashboard.growth')} description={t('dashboard.growthDesc')}>
          {L ? <Skeleton className="h-[260px] w-full" /> : (
            <Combo data={data.trend} xKey="month" height={260} xFormatter={(m) => fmtDate(`${m}-01`, 'MMM yy')}
              bars={[{ key: 'revenue', name: t('dashboard.revenue'), color: 'hsl(var(--chart-1))' }]}
              lines={[]} />
          )}
          {!L && data.trend.some((r) => r.new_companies > 0) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {data.trend.filter((r) => r.new_companies > 0).map((r) => (
                <Badge key={r.month} tone="primary">{t('dashboard.newCompanies', { month: fmtDate(`${r.month}-01`, 'MMM yy'), count: r.new_companies })}</Badge>
              ))}
            </div>
          )}
        </Panel>
        <Panel className="min-w-0" title={t('dashboard.planMix')} description={t('dashboard.planMixDesc')}>
          {L ? <Skeleton className="h-[260px] w-full" /> : data.plan_mix.length ? (
            <div className="space-y-5">
              <Donut data={data.plan_mix} height={200} centerValue={num(planTotal)} centerLabel={t('dashboard.subscriptions')} />
              <Legendish items={data.plan_mix.map((p) => ({ ...p, display: `${p.value} · ${Math.round((p.value / planTotal) * 100)}%` }))} />
            </div>
          ) : <EmptyState icon={CreditCard} title={t('dashboard.noSubs')} />}
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Panel className="min-w-0 xl:col-span-3" title={t('dashboard.topCompanies')} description={t('dashboard.topDesc')} bodyClassName="px-0 pb-0"
          action={<Link to="/platform/companies" className="shrink-0 text-[12.5px] font-medium text-primary hover:underline">{t('common:actions.viewAll')}</Link>}>
          {L ? <div className="space-y-3 px-5 pb-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            : data.top_companies.length ? (
              <ul className="divide-y border-t">
                {data.top_companies.map((c) => (
                  <li key={c.id}>
                    <Link to={`/platform/companies/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-muted/40 sm:px-5">
                      <Avatar name={c.name} className="h-9 w-9 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{c.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{t('dashboard.usage', { employees: num(c.employees), sites: num(c.sites) })}</p>
                      </div>
                      {c.plan && <Badge tone="primary" className="hidden sm:inline-flex">{c.plan}</Badge>}
                      <StatusBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={Building2} title={t('dashboard.noCompanies')} action={<Button size="sm" onClick={() => setCreating(true)}><Plus />{t('dashboard.addCompany')}</Button>} />}
        </Panel>
        <Panel className="min-w-0 xl:col-span-2" title={t('dashboard.activity')} description={t('dashboard.activityDesc')} bodyClassName="px-0 pb-2"
          action={<Link to="/platform/audit-logs" className="shrink-0 text-[12.5px] font-medium text-primary hover:underline">{t('dashboard.auditLog')}</Link>}>
          {L ? <div className="space-y-3 px-5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
            : data.activity.length ? (
              <ul className="space-y-0.5 px-2">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-muted/40">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-muted-foreground"><Activity className="h-3.5 w-3.5" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{titleCase(a.action.replace('.', ' · '))}</p>
                      <p className="truncate text-[11.5px] text-muted-foreground">{[a.user, a.company].filter(Boolean).join(' · ') || t('dashboard.system')} · {ago(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={Activity} title={t('dashboard.noActivity')} />}
        </Panel>
      </div>

      <CompanyDialog open={creating} onOpenChange={setCreating} onSaved={(c) => nav(`/platform/companies/${c.id}`)} />
    </div>
  )
}
