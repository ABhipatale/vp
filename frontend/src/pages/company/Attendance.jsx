import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CalendarCheck2, CalendarPlus, Clock, LogIn, LogOut, MapPin, RefreshCw, UserCheck, UserX, SlidersHorizontal, ChevronDown } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { cn, fmtDate, fmtTime, minutesToHM, money, monthStart, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Input, SearchInput, Select } from '@/components/ui/input'
import { Avatar, EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { PageHeader, StatCard, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import MapView from '@/components/map/MapView'
import { AttendanceDetailDialog, AttendanceFormDialog, FenceBadge } from './components/workforce/AttendanceDialogs'
import { ATTENDANCE_STATUSES, useLookups } from './components/workforce/useLookups'

const STATE_STYLE = {
  working: { tone: 'border-success/30 bg-success/[0.04]', dot: 'bg-success' },
  completed: { tone: '', dot: 'bg-primary' },
  not_punched: { tone: 'border-dashed', dot: 'bg-muted-foreground/40' },
}

function LiveBoard({ onOpen }) {
  const { t } = useTranslation('workforce')
  const { data, loading, error, refetch } = useApi('/company/attendance/live')
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const rows = data?.data || []
  const counts = useMemo(() => rows.reduce((a, r) => ({ ...a, [r.state]: (a[r.state] || 0) + 1 }), {}), [rows])
  const visible = rows.filter((r) => (filter === 'all' || r.state === filter || (filter === 'other' && !STATE_STYLE[r.state]))
    && `${r.employee.name} ${r.employee.employee_code}`.toLowerCase().includes(q.toLowerCase()))

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label={t('live.onShiftNow')} value={counts.working || 0} icon={LogIn} tone="success" loading={loading && !data} />
        <StatCard label={t('common:status.completed')} value={counts.completed || 0} icon={LogOut} tone="primary" loading={loading && !data} />
        <StatCard label={t('common:status.not_punched')} value={counts.not_punched || 0} icon={UserX} tone="danger" loading={loading && !data} />
        <StatCard label={t('live.leaveAbsentHoliday')} value={rows.length - (counts.working || 0) - (counts.completed || 0) - (counts.not_punched || 0)} icon={CalendarCheck2} tone="violet" loading={loading && !data} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput className="sm:w-72" placeholder={t('live.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex min-w-0 items-center gap-2">
          <Segmented value={filter} onChange={setFilter} className="max-w-full overflow-x-auto whitespace-nowrap scrollbar-thin"
            options={[{ value: 'all', label: `${t('common:common.all')} (${rows.length})` }, { value: 'working', label: t('common:status.working') }, { value: 'completed', label: t('common:status.completed') }, { value: 'not_punched', label: t('common:status.not_punched') }, { value: 'other', label: t('live.other') }]} />
        </div>
        <Button variant="ghost" size="sm" className="self-start sm:ml-auto sm:self-auto" onClick={() => refetch()} loading={loading && !!data}><RefreshCw />{t('common:actions.refresh')}</Button>
      </div>
      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : visible.length === 0 ? <Card><EmptyState icon={UserCheck} title={t('live.noMatch')} /></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((r) => {
            const a = r.attendance
            const st = STATE_STYLE[r.state]
            return (
              <Card key={r.employee.id} onClick={a ? () => onOpen(a.id) : undefined}
                className={cn('p-4 transition-colors', st?.tone, a && 'cursor-pointer hover:border-foreground/15')}>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Avatar name={r.employee.name} className="h-9 w-9" />
                    <span className={cn('absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-card', st?.dot || 'bg-purple-500')} />
                    {r.state === 'working' && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 animate-pulse-ring rounded-full bg-success" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.employee.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.employee.designation} · {r.assigned_site?.name || t('common:common.unassigned')}</p>
                  </div>
                  <StatusBadge status={st ? r.state : a?.status} />
                </div>
                {a?.punch_in_at && (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs">
                    <span className="tabular"><span className="text-muted-foreground">{t('att.in')}</span> <b>{fmtTime(a.punch_in_at)}</b>{a.punch_out_at && <> · <span className="text-muted-foreground">{t('att.out')}</span> <b>{fmtTime(a.punch_out_at)}</b></>}</span>
                    <span className="flex items-center gap-1.5">
                      {a.late_minutes > 0 && <Badge tone="warning">{t('att.lateBy', { m: a.late_minutes })}</Badge>}
                      {a.punch_in_within_fence === false && <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-label={t('att.outside')} />}
                      {a.approval_status === 'pending' && <Badge tone="warning">{t('att.review')}</Badge>}
                    </span>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Records({ onOpen, version }) {
  const { t } = useTranslation('workforce')
  const { sites, employees } = useLookups()
  const [f, setF] = useState({ from: monthStart(), to: today(), site_id: '', employee_id: '', status: '', approval_status: '' })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebounced(search)
  const { data, loading, error, refetch } = useApi('/company/attendance', { params: { ...f, search: q, page, per_page: 20, v: version } })
  const set = (k) => (e) => { setF((p) => ({ ...p, [k]: e.target.value })); setPage(1) }
  const [showFilters, setShowFilters] = useState(false)
  const activeFilters = ['site_id', 'employee_id', 'status', 'approval_status'].filter((k) => f[k]).length

  const columns = [
    { key: 'emp', header: t('common:common.employee'), render: (a) => <div className="flex items-center gap-2.5"><Avatar name={a.employee?.name} className="h-7 w-7" /><div><p className="font-medium">{a.employee?.name}</p><p className="text-[11px] text-muted-foreground">{a.employee?.employee_code}</p></div></div> },
    { key: 'date', header: t('common:common.date'), render: (a) => fmtDate(a.date, 'EEE, dd MMM') },
    { key: 'site', header: t('common:common.site'), render: (a) => <span className="block max-w-[160px] truncate text-muted-foreground">{a.site?.name || '—'}</span> },
    { key: 'in', header: t('att.in'), render: (a) => <span className="tabular">{fmtTime(a.punch_in_at)}</span> },
    { key: 'out', header: t('att.out'), render: (a) => (a.punch_in_at && !a.punch_out_at ? <StatusBadge status="working" /> : <span className="tabular">{fmtTime(a.punch_out_at)}</span>) },
    { key: 'worked', header: t('att.worked'), render: (a) => (a.worked_minutes ? <span className="tabular">{minutesToHM(a.worked_minutes)}</span> : '—') },
    { key: 'fence', header: t('att.geofence'), render: (a) => <FenceBadge within={a.punch_in_within_fence} distance={a.punch_in_distance_m} /> },
    { key: 'cost', header: t('pl.cost'), align: 'right', render: (a) => (
      <div className="flex flex-col items-end gap-1">
        <span className="font-medium">{money(a.labour_cost)}</span>
        <PayBadges a={a} />
      </div>
    ) },
    { key: 'status', header: t('common:common.status'), render: (a) => <div className="flex gap-1"><StatusBadge status={a.status} />{a.approval_status !== 'approved' && <StatusBadge status={a.approval_status} />}</div> },
  ]

  return (
    <Card className="overflow-hidden">
      <Toolbar>
        <SearchInput className="sm:w-56" placeholder={t('live.searchPh')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex">
          <Input type="date" aria-label={t('common:common.from')} value={f.from} onChange={set('from')} className="min-w-0 sm:w-[150px]" />
          <span className="text-muted-foreground">→</span>
          <Input type="date" aria-label={t('common:common.to')} value={f.to} onChange={set('to')} className="min-w-0 sm:w-[150px]" />
        </div>
        <div className={cn('grid-cols-2 gap-2 sm:flex', showFilters ? 'grid' : 'hidden sm:flex')}>
          <Select value={f.site_id} onChange={set('site_id')} placeholder={t('common:common.allSites')} className="sm:w-40">{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          <Select value={f.employee_id} onChange={set('employee_id')} placeholder={t('common:common.allEmployees')} className="sm:w-40">{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>
          <Select value={f.status} onChange={set('status')} placeholder={t('records.anyStatus')} className="sm:w-32">{ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select>
          <Select value={f.approval_status} onChange={set('approval_status')} placeholder={t('records.anyApproval')} className="sm:w-36">{['approved', 'pending', 'rejected'].map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select>
        </div>
        <button type="button" onClick={() => setShowFilters((v) => !v)} className="flex h-11 items-center justify-center gap-2 rounded-lg border bg-card text-[13.5px] font-medium sm:hidden">
          <SlidersHorizontal className="h-4 w-4" />{t('records.moreFilters')}{activeFilters > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">{activeFilters}</span>}
          <ChevronDown className={cn('h-4 w-4 transition', showFilters && 'rotate-180')} />
        </button>
      </Toolbar>
      <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage} onRowClick={(a) => onOpen(a.id)}
        renderMobile={(a) => (
          <div className="flex items-start gap-3">
            <Avatar name={a.employee?.name} className="mt-0.5 h-8 w-8" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-[13.5px] font-medium">{a.employee?.name}</p>
                <StatusBadge status={a.punch_in_at && !a.punch_out_at ? 'working' : a.status} />
              </div>
              <p className="text-xs text-muted-foreground tabular">{fmtDate(a.date, 'EEE, dd MMM')} · {a.punch_in_at ? `${fmtTime(a.punch_in_at)} → ${a.punch_out_at ? fmtTime(a.punch_out_at) : '…'}` : '—'}{a.worked_minutes ? ` · ${minutesToHM(a.worked_minutes)}` : ''}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="truncate text-xs text-muted-foreground">{a.site?.name}</span>
                {a.punch_in_within_fence === false && <FenceBadge within={false} distance={a.punch_in_distance_m} />}
                {a.approval_status !== 'approved' && <StatusBadge status={a.approval_status} />}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-semibold tabular">{money(a.labour_cost)}</span>
                <PayBadges a={a} />
              </div>
            </div>
          </div>
        )}
        empty={<EmptyState icon={CalendarCheck2} title={t('records.empty')} description={t('records.emptyText')} />} />
    </Card>
  )
}

/** Small badges for manual pay changes on a day. */
function PayBadges({ a }) {
  const { t } = useTranslation('workforce')
  return (
    <>
      {a.overtime_amount > 0 && <Badge tone="primary">{t('pay.badgeOt', { amount: money(a.overtime_amount) })}</Badge>}
      {a.wage_override != null && <Badge tone="violet">{t('pay.badgeCustom', { amount: money(a.wage_override) })}</Badge>}
    </>
  )
}

function LocationsMap() {
  const { t } = useTranslation('workforce')
  const { sites, employees } = useLookups()
  const [date, setDate] = useState(today())
  const [employeeId, setEmployeeId] = useState('')
  const { data, loading, error, refetch } = useApi('/company/attendance/locations', { params: { date, employee_id: employeeId } })
  const locs = data || []
  const byEmp = useMemo(() => {
    const m = {}
    locs.forEach((l) => { (m[l.employee_id] ||= { employee: l.employee, points: [] }).points.push(l) })
    return Object.values(m)
  }, [locs])
  const outside = locs.filter((l) => l.within_fence === false).length

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <Panel title={t('map.title')} description={t('map.points', { count: locs.length, outside })}
        action={<div className="flex flex-wrap justify-end gap-2">
          <Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className="w-[150px]" />
          <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder={t('common:common.allEmployees')} className="w-44">{employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</Select>
        </div>}>
        {error ? <ErrorState message={error} onRetry={refetch} /> : loading && !data ? <Skeleton className="h-[520px]" /> : (
          <MapView height={typeof window !== 'undefined' && window.innerWidth < 640 ? 360 : 520} sites={sites.filter((s) => s.latitude)}
            path={employeeId ? locs.map((l) => [l.latitude, l.longitude]) : undefined}
            fitTo={locs.length ? locs.map((l) => [l.latitude, l.longitude]) : undefined}
            markers={locs.map((l) => ({
              id: l.id, lat: l.latitude, lng: l.longitude, radius: l.type === 'ping' ? 4 : 7,
              label: `${l.employee?.name} · ${t(`map.type.${l.type}`)}`,
              sub: `${fmtTime(l.recorded_at)}${l.distance_m != null ? ` · ${t('map.fromSite', { m: l.distance_m })}` : ''}`,
              tone: l.within_fence === false ? 'danger' : l.type === 'punch_out' ? 'primary' : l.type === 'ping' ? 'info' : 'success',
            }))} />
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
          {[['bg-emerald-500', t('map.type.punch_in')], ['bg-blue-600', t('map.type.punch_out')], ['bg-sky-500', t('map.type.ping')], ['bg-red-500', t('att.outside')]].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-full', c)} />{l}</span>
          ))}
        </div>
      </Panel>
      <Panel title={t('map.employees')} bodyClassName="px-0 pb-2">
        {byEmp.length === 0 ? <EmptyState icon={MapPin} title={t('map.noPoints')} description={t('map.noPointsText', { date: fmtDate(date) })} /> : (
          <ul className="max-h-[560px] divide-y overflow-y-auto scrollbar-thin">
            {byEmp.map(({ employee, points }) => {
              const bad = points.some((p) => p.within_fence === false)
              return (
                <li key={employee?.id}>
                  <button onClick={() => setEmployeeId(String(employee?.id) === employeeId ? '' : String(employee?.id))}
                    className={cn('flex w-full items-center gap-3 px-5 py-2.5 text-left transition hover:bg-muted/50', String(employee?.id) === employeeId && 'bg-primary/5')}>
                    <Avatar name={employee?.name} className="h-7 w-7" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{employee?.name}</span><span className="text-xs text-muted-foreground">{t('map.pointsFirst', { count: points.length, time: fmtTime(points[0].recorded_at) })}</span></span>
                    {bad ? <AlertTriangle className="h-4 w-4 text-destructive" /> : <MapPin className="h-4 w-4 text-success" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}

export default function Attendance() {
  const { t } = useTranslation('workforce')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'live'
  const [detail, setDetail] = useState(null)
  const [edit, setEdit] = useState(null)
  const [manual, setManual] = useState(false)
  const [version, setVersion] = useState(0)
  const bump = () => setVersion((v) => v + 1)

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('common:nav.attendance')} description={t('attendance.subtitle', { date: fmtDate(new Date(), 'EEEE, dd MMM yyyy') })}
        actions={<Button className="max-sm:w-full" onClick={() => setManual(true)}><CalendarPlus />{t('att.manual')}</Button>} />

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'live' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="live"><Clock />{t('attendance.tabs.live')}</TabsTrigger>
          <TabsTrigger value="records"><CalendarCheck2 />{t('attendance.tabs.records')}</TabsTrigger>
          <TabsTrigger value="map"><MapPin />{t('attendance.tabs.map')}</TabsTrigger>
        </TabsList>
        <TabsContent value="live"><LiveBoard key={version} onOpen={setDetail} /></TabsContent>
        <TabsContent value="records"><Records onOpen={setDetail} version={version} /></TabsContent>
        <TabsContent value="map"><LocationsMap /></TabsContent>
      </Tabs>

      <AttendanceDetailDialog id={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onChanged={bump} onEdit={(a) => { setDetail(null); setEdit(a) }} />
      <AttendanceFormDialog open={!!edit} attendance={edit} onOpenChange={(v) => !v && setEdit(null)} onSaved={bump} />
      <AttendanceFormDialog open={manual} onOpenChange={setManual} onSaved={bump} />
    </div>
  )
}
