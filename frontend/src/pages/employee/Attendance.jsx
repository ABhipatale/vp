import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import { AlertTriangle, ChevronLeft, ChevronRight, FilePenLine, MapPin } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate, fmtTime, minutesToHM, num, thisMonth } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import CorrectionDialog from './CorrectionDialog'

const DOT = { present: 'bg-success', late: 'bg-warning', overtime: 'bg-primary', half_day: 'bg-info', absent: 'bg-destructive', on_leave: 'bg-purple-500', holiday: 'bg-muted-foreground' }
const LEGEND = ['present', 'late', 'half_day', 'absent', 'on_leave'] // overtime is added by the admin, not a day status

export default function Attendance() {
  const { t } = useTranslation('employee')
  const [month, setMonth] = useState(thisMonth())
  const [correction, setCorrection] = useState(null)
  const { data, loading, error, refetch } = useApi('/me/attendance', { params: { month } })
  const first = parseISO(`${month}-01`)
  const byDate = useMemo(() => Object.fromEntries((data?.data || []).map((a) => [a.date, a])), [data])
  const days = eachDayOfInterval({ start: startOfMonth(first), end: endOfMonth(first) })
  const lead = (getDay(days[0]) + 6) % 7 // Monday-first grid
  const todayKey = format(new Date(), 'yyyy-MM-dd')
  const weekdays = t('attendance.weekdays', { returnObjects: true })
  const s = data?.summary

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t('attendance.title')}</h1>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label={t('attendance.prevMonth')} onClick={() => setMonth(format(addMonths(first, -1), 'yyyy-MM'))}><ChevronLeft /></Button>
          <span className="min-w-[7.5rem] text-center text-[13.5px] font-medium">{fmtDate(first, 'MMMM yyyy')}</span>
          <Button variant="outline" size="icon" aria-label={t('attendance.nextMonth')} disabled={month >= thisMonth()} onClick={() => setMonth(format(addMonths(first, 1), 'yyyy-MM'))}><ChevronRight /></Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={refetch} />}

      <Card className="p-4">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
          {weekdays.map((d, i) => <div key={i}>{d}</div>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {Array.from({ length: lead }).map((_, i) => <div key={`x${i}`} />)}
          {days.map((d) => {
            const key = format(d, 'yyyy-MM-dd')
            const a = byDate[key]
            return (
              <div key={key} className={cn('flex aspect-square flex-col items-center justify-center rounded-lg text-[13px] tabular', key === todayKey && 'ring-2 ring-primary', a ? 'bg-muted/60' : 'text-muted-foreground')}>
                {d.getDate()}
                <span className={cn('mt-0.5 h-1.5 w-1.5 rounded-full', a ? DOT[a.status] || 'bg-muted-foreground' : 'bg-transparent')} />
              </div>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t pt-3 text-[11px] text-muted-foreground">
          {LEGEND.map((k) => (
            <span key={k} className="flex items-center gap-1"><span className={cn('h-2 w-2 rounded-full', DOT[k])} />{t(`common:status.${k}`)}</span>
          ))}
        </div>
      </Card>

      <Card className="grid grid-cols-3 divide-x">
        {[[t('attendance.daysPresent'), s?.present ?? 0], [t('attendance.hours'), num(s?.hours, 1)], [t('attendance.overtime'), `${num(s?.overtime_hours, 1)}h`]].map(([l, v]) => (
          <div key={l} className="min-w-0 px-2 py-3 text-center">
            {loading && !data ? <Skeleton className="mx-auto h-6 w-10" /> : <p className="text-[17px] font-semibold tabular">{v}</p>}
            <p className="truncate text-[11px] text-muted-foreground">{l}</p>
          </div>
        ))}
      </Card>

      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-[15px] font-semibold">{t('attendance.dailyLog')}</h2>
        <Button variant="soft" size="sm" className="h-9" onClick={() => setCorrection({})}><FilePenLine />{t('attendance.requestCorrection')}</Button>
      </div>

      {loading && !data ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : data?.data?.length ? (
        <Card className="divide-y">
          {data.data.map((a) => (
            <div key={a.id} className="px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold">{fmtDate(a.date, 'EEE, d MMM')}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground tabular">
                    {a.punch_in_at ? `${fmtTime(a.punch_in_at)} → ${a.punch_out_at ? fmtTime(a.punch_out_at) : t('attendance.inProgress')}` : t('attendance.noPunches')}
                    {a.worked_minutes > 0 && ` · ${minutesToHM(a.worked_minutes)}`}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={a.punch_in_at && !a.punch_out_at ? 'working' : a.status} />
                  {a.approval_status !== 'approved' && <StatusBadge status={a.approval_status} />}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                {a.site && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{a.site.name}</span></span>}
                {a.punch_in_within_fence === false && <span className="flex items-center gap-1 text-warning"><AlertTriangle className="h-3 w-3" />{t('attendance.outsideSite', { distance: a.punch_in_distance_m })}</span>}
                {a.late_minutes > 0 && <span>{t('attendance.late', { minutes: a.late_minutes })}</span>}
                {a.overtime_minutes > 0 && <span>{t('attendance.ot', { time: minutesToHM(a.overtime_minutes) })}</span>}
                {a.auto_closed && <span className="text-warning">{t('attendance.autoClosed')}</span>}
                <button className="-my-2 ml-auto rounded-md px-2 py-2 font-medium text-primary" onClick={() => setCorrection({ date: a.date })}>{t('attendance.fix')}</button>
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <Card><EmptyState icon={MapPin} title={t('attendance.empty')} description={t('attendance.emptyText')} /></Card>
      )}

      <CorrectionDialog open={!!correction} initial={correction} onOpenChange={(o) => !o && setCorrection(null)} onDone={refetch} />
    </div>
  )
}
