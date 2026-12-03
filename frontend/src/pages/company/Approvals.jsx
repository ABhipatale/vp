import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CalendarCheck2, Check, ClipboardCheck, FileClock, Plane, X } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, fmtTime, minutesToHM } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { AttendanceDetailDialog, AttendanceFormDialog, FenceBadge, ReviewDialog } from './components/workforce/AttendanceDialogs'

const Emp = ({ e }) => (
  <div className="flex items-center gap-2.5">
    <Avatar name={e?.name} className="h-7 w-7" />
    <div><p className="font-medium">{e?.name}</p><p className="text-[11px] text-muted-foreground">{e?.employee_code}</p></div>
  </div>
)

function ReasonBadges({ a }) {
  const { t } = useTranslation('workforce')
  return (
    <div className="flex flex-wrap gap-1">
      {(a.punch_in_within_fence === false || a.punch_out_within_fence === false) && <FenceBadge within={false} distance={a.punch_in_within_fence === false ? a.punch_in_distance_m : a.punch_out_distance_m} />}
      {a.auto_closed && <Badge tone="warning">{t('approvals.autoClosed')}</Badge>}
      {a.punch_in_within_fence !== false && a.punch_out_within_fence !== false && !a.auto_closed && <Badge>{t('approvals.manualReview')}</Badge>}
    </div>
  )
}

function ReviewButtons({ onApprove, onReject, className }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex justify-end gap-1.5', className)} onClick={(e) => e.stopPropagation()}>
      <Button size="sm" variant="outline" className="text-destructive max-sm:flex-1" onClick={onReject}><X />{t('actions.reject')}</Button>
      <Button size="sm" variant="success" className="max-sm:flex-1" onClick={onApprove}><Check />{t('actions.approve')}</Button>
    </div>
  )
}

function PendingAttendance({ onCount }) {
  const { t } = useTranslation('workforce')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState([])
  const [detail, setDetail] = useState(null)
  const [edit, setEdit] = useState(null)
  const [review, setReview] = useState(null)
  const { data, loading, error, refetch } = useApi('/company/attendance', { params: { approval_status: 'pending', page, per_page: 20 } })
  const m = useMutation()
  const rows = data?.data || []
  const reload = () => { setSelected([]); refetch(); onCount?.() }

  const bulk = async (decision) => {
    await m.run('post', '/company/attendance/bulk-review', { ids: selected, decision }, { success: (r) => r.message })
    reload()
  }
  const single = async (note) => {
    await m.run('post', `/company/attendance/${review.id}/review`, { decision: review.decision, note: note || null }, { success: t(`approvals.attendance_${review.decision}`) })
    setReview(null)
    reload()
  }
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id))
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const columns = [
    {
      key: 'sel',
      header: <input type="checkbox" aria-label={t('common:actions.selectAll')} checked={allChecked} onChange={() => setSelected(allChecked ? [] : rows.map((r) => r.id))} className="h-4 w-4 accent-[hsl(var(--primary))]" />,
      render: (a) => <input type="checkbox" aria-label={t('common:actions.select')} checked={selected.includes(a.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(a.id)} className="h-4 w-4 accent-[hsl(var(--primary))]" />,
    },
    { key: 'emp', header: t('common:common.employee'), render: (a) => <Emp e={a.employee} /> },
    { key: 'date', header: t('common:common.date'), render: (a) => fmtDate(a.date, 'EEE, dd MMM') },
    { key: 'site', header: t('common:common.site'), render: (a) => <span className="block max-w-[160px] truncate text-muted-foreground">{a.site?.name || '—'}</span> },
    { key: 'time', header: t('att.inOut'), render: (a) => <span className="tabular">{fmtTime(a.punch_in_at)} → {a.punch_out_at ? fmtTime(a.punch_out_at) : '…'}</span> },
    { key: 'worked', header: t('att.worked'), render: (a) => (a.worked_minutes ? minutesToHM(a.worked_minutes) : '—') },
    {
      key: 'reason', header: t('common:common.reason'),
      render: (a) => <ReasonBadges a={a} />,
    },
    { key: 'status', header: t('common:common.status'), render: (a) => <StatusBadge status={a.status} /> },
    { key: 'act', header: '', align: 'right', render: (a) => <ReviewButtons onApprove={() => setReview({ id: a.id, decision: 'approved' })} onReject={() => setReview({ id: a.id, decision: 'rejected' })} /> },
  ]

  return (
    <Card className="overflow-hidden">
      <div className={cn('flex flex-col gap-2 border-b p-4 sm:flex-row sm:items-center', selected.length && 'bg-primary/[0.04]')}>
        <div className="flex-1">
          <p className="text-sm font-semibold">{selected.length ? t('approvals.selected', { count: selected.length }) : t('approvals.attendanceTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('approvals.attendanceText')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rows.length > 0 && (
            <label className="flex items-center gap-2 text-[13px] font-medium sm:hidden">
              <input type="checkbox" checked={allChecked} onChange={() => setSelected(allChecked ? [] : rows.map((r) => r.id))} className="h-4 w-4 accent-[hsl(var(--primary))]" />{t('common:actions.selectAll')}
            </label>
          )}
          {selected.length > 0 && (
            <div className="flex w-full gap-2 sm:w-auto">
              <Button size="sm" variant="outline" className="text-destructive max-sm:flex-1" loading={m.loading} onClick={() => bulk('rejected')}><X />{t('approvals.rejectSelected')}</Button>
              <Button size="sm" variant="success" className="max-sm:flex-1" loading={m.loading} onClick={() => bulk('approved')}><Check />{t('approvals.approveSelected')}</Button>
            </div>
          )}
        </div>
      </div>
      <DataTable columns={columns} rows={rows} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage} onRowClick={(a) => setDetail(a.id)}
        renderMobile={(a) => (
          <div className="flex gap-3">
            <input type="checkbox" aria-label={t('common:actions.select')} checked={selected.includes(a.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(a.id)} className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="truncate text-[13.5px] font-medium">{a.employee?.name}</p><p className="text-xs text-muted-foreground">{fmtDate(a.date, 'EEE, dd MMM')} · <span className="tabular">{fmtTime(a.punch_in_at)} → {a.punch_out_at ? fmtTime(a.punch_out_at) : '…'}</span></p></div>
                <StatusBadge status={a.status} />
              </div>
              <ReasonBadges a={a} />
              <ReviewButtons className="pt-1" onApprove={() => setReview({ id: a.id, decision: 'approved' })} onReject={() => setReview({ id: a.id, decision: 'rejected' })} />
            </div>
          </div>
        )}
        empty={<EmptyState icon={CalendarCheck2} title={t('approvals.caughtUp')} description={t('approvals.caughtUpText')} />} />
      <AttendanceDetailDialog id={detail} open={!!detail} onOpenChange={(v) => !v && setDetail(null)} onChanged={reload} onEdit={(a) => { setDetail(null); setEdit(a) }} />
      <AttendanceFormDialog open={!!edit} attendance={edit} onOpenChange={(v) => !v && setEdit(null)} onSaved={reload} />
      <ReviewDialog open={!!review} onOpenChange={(v) => !v && setReview(null)} decision={review?.decision} loading={m.loading} onConfirm={single}
        title={review?.decision === 'approved' ? t('approvals.approveAttendance') : t('approvals.rejectAttendance')} />
    </Card>
  )
}

function RequestList({ kind, onCount }) {
  const { t } = useTranslation('workforce')
  const [status, setStatus] = useState('pending')
  const [page, setPage] = useState(1)
  const [review, setReview] = useState(null)
  const url = kind === 'corrections' ? '/company/corrections' : '/company/leaves'
  const { data, loading, error, refetch } = useApi(url, { params: { status, page, per_page: 15 } })
  const m = useMutation()

  const submit = async (note) => {
    await m.run('post', `${url}/${review.id}/review`, { decision: review.decision, note: note || null }, { success: t(`approvals.request_${review.decision}`) })
    setReview(null)
    refetch()
    onCount?.()
  }

  const reviewCol = {
    key: 'act', header: '', align: 'right',
    render: (r) => (r.status === 'pending'
      ? <ReviewButtons onApprove={() => setReview({ id: r.id, decision: 'approved' })} onReject={() => setReview({ id: r.id, decision: 'rejected' })} />
      : <span className="text-xs text-muted-foreground">{r.review_note || (r.reviewed_at ? t('approvals.reviewedOn', { date: fmtDate(r.reviewed_at) }) : '')}</span>),
  }

  const columns = kind === 'corrections' ? [
    { key: 'emp', header: t('common:common.employee'), render: (c) => <Emp e={c.employee} /> },
    { key: 'date', header: t('common:common.date'), render: (c) => fmtDate(c.date, 'EEE, dd MMM') },
    { key: 'current', header: t('approvals.recorded'), render: (c) => (c.attendance ? <span className="tabular text-muted-foreground">{fmtTime(c.attendance.punch_in_at)} → {fmtTime(c.attendance.punch_out_at)}</span> : <span className="text-xs text-muted-foreground">{t('approvals.noRecord')}</span>) },
    { key: 'requested', header: t('approvals.requested'), render: (c) => <span className="tabular font-medium">{c.requested_punch_in_at ? fmtTime(c.requested_punch_in_at) : '—'} → {c.requested_punch_out_at ? fmtTime(c.requested_punch_out_at) : '—'}</span> },
    { key: 'reason', header: t('common:common.reason'), className: 'whitespace-normal min-w-[220px] max-w-[320px] text-muted-foreground' },
    { key: 'status', header: t('common:common.status'), render: (c) => <StatusBadge status={c.status} /> },
    reviewCol,
  ] : [
    { key: 'emp', header: t('common:common.employee'), render: (l) => <Emp e={l.employee} /> },
    { key: 'type', header: t('common:common.type'), render: (l) => <Badge tone={l.leave_type === 'unpaid' ? 'neutral' : 'violet'}>{t(`approvals.leaveType.${l.leave_type}`)}</Badge> },
    { key: 'dates', header: t('approvals.dates'), render: (l) => <span>{fmtDate(l.from_date, 'dd MMM')} → {fmtDate(l.to_date, 'dd MMM yyyy')}</span> },
    { key: 'days', header: t('pl.days'), align: 'right', render: (l) => l.days },
    { key: 'reason', header: t('common:common.reason'), className: 'whitespace-normal min-w-[220px] max-w-[320px] text-muted-foreground' },
    { key: 'requested', header: t('approvals.requested'), render: (l) => <span className="text-muted-foreground">{fmtDate(l.created_at)}</span> },
    { key: 'status', header: t('common:common.status'), render: (l) => <StatusBadge status={l.status} /> },
    reviewCol,
  ]

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">{kind === 'corrections' ? t('approvals.correctionsTitle') : t('approvals.leavesTitle')}</p>
          <p className="text-xs text-muted-foreground">{kind === 'corrections' ? t('approvals.correctionsText') : t('approvals.leavesText')}</p>
        </div>
        <Segmented value={status} onChange={(v) => { setStatus(v); setPage(1) }} className="max-w-full self-start overflow-x-auto whitespace-nowrap sm:self-auto"
          options={[{ value: 'pending', label: t('common:status.pending') }, { value: 'approved', label: t('common:status.approved') }, { value: 'rejected', label: t('common:status.rejected') }, { value: '', label: t('common:common.all') }]} />
      </div>
      <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage}
        renderMobile={(r) => (
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium">{r.employee?.name}</p>
                <p className="text-xs text-muted-foreground tabular">
                  {kind === 'corrections'
                    ? <>{fmtDate(r.date, 'EEE, dd MMM')} · {t('approvals.requested')}: {r.requested_punch_in_at ? fmtTime(r.requested_punch_in_at) : '—'} → {r.requested_punch_out_at ? fmtTime(r.requested_punch_out_at) : '—'}</>
                    : <>{t(`approvals.leaveType.${r.leave_type}`)} · {fmtDate(r.from_date, 'dd MMM')} → {fmtDate(r.to_date, 'dd MMM')} · {t('approvals.daysCount', { count: Number(r.days) })}</>}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </div>
            {r.reason && <p className="text-xs text-muted-foreground">{r.reason}</p>}
            {r.status === 'pending'
              ? <ReviewButtons className="pt-1" onApprove={() => setReview({ id: r.id, decision: 'approved' })} onReject={() => setReview({ id: r.id, decision: 'rejected' })} />
              : r.review_note && <p className="text-xs">{r.review_note}</p>}
          </div>
        )}
        empty={<EmptyState icon={kind === 'corrections' ? FileClock : Plane} title={status === 'pending' ? t('approvals.noPending') : t('approvals.noRequests')} description={status === 'pending' ? t('approvals.caughtUpShort') : undefined} />} />
      <ReviewDialog open={!!review} onOpenChange={(v) => !v && setReview(null)} decision={review?.decision} loading={m.loading} onConfirm={submit}
        title={t(`approvals.${review?.decision === 'approved' ? 'approve' : 'reject'}_${kind}`)} />
    </Card>
  )
}

export default function Approvals() {
  const { t } = useTranslation('workforce')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'attendance'
  const { data, refetch } = useApi('/company/dashboard')
  const p = data?.pending || {}
  const count = (n) => (n > 0 ? <span className="rounded-full bg-warning/15 px-1.5 text-[10px] font-bold text-warning">{n}</span> : null)

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('common:nav.approvals')} description={t('approvals.subtitle')}
        actions={<Badge tone={(p.attendance || 0) + (p.corrections || 0) + (p.leaves || 0) ? 'warning' : 'success'} dot className="px-3 py-1 text-xs">
          <ClipboardCheck className="h-3.5 w-3.5" />{t('approvals.pendingCount', { count: (p.attendance || 0) + (p.corrections || 0) + (p.leaves || 0) })}
        </Badge>} />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'attendance' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="attendance">{t('common:nav.attendance')} {count(p.attendance)}</TabsTrigger>
          <TabsTrigger value="corrections">{t('approvals.tabs.corrections')} {count(p.corrections)}</TabsTrigger>
          <TabsTrigger value="leaves">{t('approvals.tabs.leave')} {count(p.leaves)}</TabsTrigger>
        </TabsList>
        <TabsContent value="attendance"><PendingAttendance onCount={() => refetch({ silent: true })} /></TabsContent>
        <TabsContent value="corrections"><RequestList kind="corrections" onCount={() => refetch({ silent: true })} /></TabsContent>
        <TabsContent value="leaves"><RequestList kind="leaves" onCount={() => refetch({ silent: true })} /></TabsContent>
      </Tabs>
    </div>
  )
}
