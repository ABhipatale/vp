import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Building2, CalendarCheck2, CreditCard, Mail, MapPinned, Pencil, Phone, RefreshCcw, ShieldCheck, Users } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { ago, fmtDate, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Avatar, EmptyState, ErrorState, KV, Skeleton } from '@/components/ui/misc'
import { MetricStrip } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Bars } from '@/components/charts'
import { CompanyDialog, StatusDialog, SubscriptionDialog } from './components/dialogs'
import { CompanyActions } from './Companies'

export default function CompanyDetail() {
  const { t } = useTranslation('platform')
  const { id } = useParams()
  const nav = useNavigate()
  const { data: c, loading, error, refetch } = useApi(`/platform/companies/${id}`)
  const [editing, setEditing] = useState(false)
  const [statusTo, setStatusTo] = useState(null)
  const [subOpen, setSubOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const archive = useMutation()
  const markPaid = useMutation()

  if (error && !c) return <ErrorState message={error} onRetry={refetch} />
  if (loading && !c) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
        <Skeleton className="h-72" />
      </div>
    )
  }

  const subs = [...(c.subscriptions || [])].sort((a, b) => b.id - a.id)
  const current = subs[0]
  const avgAttendance = c.attendance_last_30?.length ? c.attendance_last_30.reduce((a, r) => a + r.total, 0) / c.attendance_last_30.length : 0
  const refreshSilently = () => refetch({ silent: true })
  const payButton = (s) => !s.paid_at && !['cancelled', 'expired'].includes(s.status) ? (
    <Button size="sm" variant="outline" loading={markPaid.loading} onClick={async (e) => {
      e.stopPropagation()
      await markPaid.run('put', `/platform/subscriptions/${s.id}`, { mark_paid: true }, { success: t('detail.markedPaid') })
      refreshSilently()
    }}>{t('detail.markPaid')}</Button>
  ) : null

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <Link to="/platform/companies" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" />{t('detail.back')}</Link>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={c.name} className="h-12 w-12 rounded-xl text-sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{c.name}</h1>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{t('detail.since', { date: fmtDate(c.created_at, 'MMM yyyy') })} · {c.timezone} · {c.currency}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => setEditing(true)}><Pencil />{t('common:actions.edit')}</Button>
            <Button className="flex-1 sm:flex-none" onClick={() => setSubOpen(true)}><RefreshCcw />{t('detail.changePlan')}</Button>
            <CompanyActions company={c} onEdit={() => setEditing(true)} onStatus={setStatusTo} onArchive={() => setArchiveOpen(true)} />
          </div>
        </div>
      </div>

      {c.status !== 'active' && (
        <Card className="flex flex-col gap-3 border-destructive/30 bg-destructive/[0.05] p-4 sm:flex-row sm:items-center">
          <ShieldCheck className="h-5 w-5 shrink-0 text-destructive" />
          <p className="flex-1 text-sm"><b>{t('detail.inactiveBanner', { status: t(`common:status.${c.status}`) })}</b> {t('detail.inactiveText')}</p>
          <Button variant="outline" size="sm" onClick={() => setStatusTo('active')}>{t('companies.actions.activate')}</Button>
        </Card>
      )}

      <MetricStrip items={[
        { label: t('detail.employees'), value: num(c.employees_count), icon: Users, hint: current?.plan?.max_employees ? t('detail.limit', { count: current.plan.max_employees }) : t('detail.unlimited') },
        { label: t('detail.sites'), value: num(c.sites_count), icon: MapPinned, hint: current?.plan?.max_sites ? t('detail.limit', { count: current.plan.max_sites }) : t('detail.unlimited') },
        { label: t('detail.users'), value: num(c.users_count), icon: ShieldCheck, hint: t('detail.admins', { count: c.users?.length || 0 }) },
        { label: t('detail.avgAttendance'), value: num(avgAttendance, 1), icon: CalendarCheck2, hint: t('detail.last30') },
      ]} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="min-w-0 xl:col-span-2" title={t('detail.activity')} description={t('detail.activityDesc')}>
          {c.attendance_last_30?.length ? (
            <Bars data={c.attendance_last_30} xKey="date" xFormatter={(d) => fmtDate(d, 'dd MMM')} height={250} series={[{ key: 'total', name: t('detail.punchedIn') }]} />
          ) : <EmptyState icon={CalendarCheck2} title={t('detail.noAttendance')} description={t('detail.noAttendanceText')} />}
        </Panel>
        <Panel className="min-w-0" title={t('detail.profile')}>
          <div className="divide-y">
            <KV label={t('common:common.email')}>{c.email ? <span className="inline-flex min-w-0 items-center gap-1.5 break-all"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{c.email}</span> : '—'}</KV>
            <KV label={t('common:common.phone')}>{c.phone ? <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{c.phone}</span> : '—'}</KV>
            <KV label={t('common:common.address')}>{c.address || '—'}</KV>
            <KV label={t('detail.gst')}>{c.gst_number || '—'}</KV>
            <KV label={t('detail.geofenceMode')}>{c.settings?.geofence_mode ? t(`detail.geofence.${c.settings.geofence_mode}`) : '—'}</KV>
            <KV label={t('detail.tracking')}>{c.settings?.location_tracking_enabled ? t('detail.enabled') : t('detail.disabled')}</KV>
            <KV label={t('detail.slug')}><span className="font-mono text-xs">{c.slug}</span></KV>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="min-w-0 xl:col-span-2" title={t('detail.history')} description={current ? t('detail.current', { plan: current.plan?.name, status: t(`common:status.${current.status}`) }) : t('detail.noSub')} bodyClassName="px-0 pb-0"
          action={<Button variant="soft" size="sm" className="shrink-0" onClick={() => setSubOpen(true)}><CreditCard />{t('detail.newPeriod')}</Button>}>
          <DataTable rows={subs} rowKey="id"
            empty={<EmptyState icon={CreditCard} title={t('detail.noSub')} />}
            renderMobile={(s) => (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2"><span className="font-medium">{s.plan?.name}</span><StatusBadge status={s.status} /></div>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{fmtDate(s.starts_at)} – {s.ends_at ? fmtDate(s.ends_at) : t('detail.open')}</span>
                  <span className="font-medium text-foreground tabular">{money(s.amount, { decimals: 0 })}{s.billing_cycle === 'yearly' ? t('detail.perYear') : t('detail.perMonth')}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  {s.paid_at ? <span className="text-xs text-muted-foreground">{t('detail.paid')} {fmtDate(s.paid_at)}</span> : <Badge tone="warning">{t('detail.unpaid')}</Badge>}
                  {payButton(s)}
                </div>
              </div>
            )}
            columns={[
              { key: 'plan', header: t('companies.plan'), render: (s) => <span className="font-medium">{s.plan?.name}</span> },
              { key: 'period', header: t('detail.period'), render: (s) => <span className="text-muted-foreground">{fmtDate(s.starts_at)} – {s.ends_at ? fmtDate(s.ends_at) : t('detail.open')}</span> },
              { key: 'amount', header: t('detail.amount'), align: 'right', render: (s) => <>{money(s.amount, { decimals: 0 })}<span className="text-xs text-muted-foreground">{s.billing_cycle === 'yearly' ? t('detail.perYear') : t('detail.perMonth')}</span></> },
              { key: 'paid_at', header: t('detail.paid'), render: (s) => s.paid_at ? <span className="text-muted-foreground">{fmtDate(s.paid_at)}</span> : <Badge tone="warning">{t('detail.unpaid')}</Badge> },
              { key: 'status', header: t('common:common.status'), render: (s) => <StatusBadge status={s.status} /> },
              { key: 'a', header: '', align: 'right', render: payButton },
            ]} />
        </Panel>
        <Panel className="min-w-0" title={t('detail.adminsTitle')} description={t('detail.adminsDesc')} bodyClassName="px-0 pb-2">
          {c.users?.length ? (
            <ul className="divide-y border-t">
              {c.users.map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={u.name} src={u.avatar_path ? `/storage/${u.avatar_path}` : undefined} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    <p className="text-[11px] text-muted-foreground">{t('detail.lastLogin', { when: u.last_login_at ? ago(u.last_login_at) : t('detail.never') })}</p>
                  </div>
                  <StatusBadge status={u.is_active ? 'active' : 'inactive'} />
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Building2} title={t('detail.noAdmins')} />}
        </Panel>
      </div>

      <CompanyDialog open={editing} onOpenChange={setEditing} company={c} onSaved={refreshSilently} />
      <StatusDialog company={c} status={statusTo} onOpenChange={setStatusTo} onDone={refreshSilently} />
      <SubscriptionDialog open={subOpen} onOpenChange={setSubOpen} companyId={c.id} current={current} onSaved={refreshSilently} />
      <ConfirmDialog open={archiveOpen} onOpenChange={setArchiveOpen} destructive loading={archive.loading} confirmLabel={t('companies.archive')}
        title={t('companies.archiveTitle', { name: c.name })} description={t('detail.archiveText')}
        onConfirm={async () => {
          await archive.run('delete', `/platform/companies/${c.id}`, null, { success: t('companies.archived') })
          nav('/platform/companies')
        }} />
    </div>
  )
}
