import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, LocateFixed, LogIn, LogOut, MapPin, RefreshCw, ShieldCheck, Timer } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/context/AuthContext'
import { distanceM, getBestPosition } from '@/lib/geo'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate, fmtTime, minutesToHM, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, Textarea } from '@/components/ui/input'
import { ErrorState, Skeleton } from '@/components/ui/misc'
import { Bars } from '@/components/charts'
import MapView from '@/components/map/MapView'
import { useOnline } from '@/components/layout/AppShell'

function useClock(serverTime) {
  // Display clock anchored to server time to avoid trusting a wrong device clock.
  const offset = useRef(0)
  const [now, setNow] = useState(new Date())
  useEffect(() => { if (serverTime) offset.current = new Date(serverTime).getTime() - Date.now() }, [serverTime])
  useEffect(() => {
    const t = setInterval(() => setNow(new Date(Date.now() + offset.current)), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

function Elapsed({ since, now }) {
  const mins = Math.max(0, Math.floor((now - new Date(since)) / 60000))
  const secs = Math.max(0, Math.floor((now - new Date(since)) / 1000) % 60)
  return <span className="tabular">{minutesToHM(mins)} <span className="text-muted-foreground">{String(secs).padStart(2, '0')}s</span></span>
}

/** Background location pings during an active shift (only with consent & while app is open). */
function useShiftTracking(enabled, intervalMin) {
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    const ping = async () => {
      if (stopped || document.visibilityState !== 'visible') return
      try {
        const fix = await getBestPosition({ maxWaitMs: 8000, goodEnoughM: 50 })
        await api.post('/me/location-ping', fix)
      } catch { /* ignore: tracking is best-effort */ }
    }
    ping()
    const t = setInterval(ping, Math.max(5, intervalMin) * 60000)
    return () => { stopped = true; clearInterval(t) }
  }, [enabled, intervalMin])
}

const greetingKey = (d) => { const h = d.getHours(); return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening' }

/** lib/geo.js throws English messages; map them to a translation key. */
export function geoErrorKey(message = '') {
  const m = message.toLowerCase()
  if (m.includes('denied')) return 'geo.denied'
  if (m.includes('system settings')) return 'geo.mac'
  if (m.includes('timed out')) return 'geo.timeout'
  if (m.includes('https') || m.includes('secure')) return 'geo.secure'
  if (m.includes('does not support')) return 'geo.unsupported'
  return 'geo.unavailable'
}

export default function Home() {
  const { t } = useTranslation('employee')
  const { user } = useAuth()
  const { data, loading, error, refetch } = useApi('/me/dashboard')
  const online = useOnline()
  const now = useClock(data?.server_time)
  const [fix, setFix] = useState(null)
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'in' | 'out'
  const [notes, setNotes] = useState('')
  const [consentOpen, setConsentOpen] = useState(false)

  const open = data?.open_session
  const today = data?.today
  const site = data?.site
  const done = today?.punch_out_at && !open
  const mode = open ? 'out' : 'in'

  const tracking = data?.tracking
  useShiftTracking(!!open && tracking?.enabled && tracking?.consented, tracking?.interval_minutes || 15)

  useEffect(() => {
    if (data && tracking?.enabled && !tracking?.consented) {
      try { if (!sessionStorage.getItem('w360-consent-asked')) setConsentOpen(true) } catch { setConsentOpen(true) }
    }
  }, [data, tracking?.enabled, tracking?.consented])

  const locate = useCallback(async () => {
    setGeoError('')
    setLocating(true)
    try {
      const f = { ...(await getBestPosition({ onUpdate: setFix })), at: Date.now() }
      setFix(f)
      return f
    } catch (e) {
      setGeoError(t(e.key ? `geo.${e.key}` : geoErrorKey(e.message)))
      return null
    } finally {
      setLocating(false)
    }
  }, [t])

  const distance = fix && site?.latitude ? distanceM(fix.latitude, fix.longitude, site.latitude, site.longitude) : null
  const inside = distance !== null ? distance <= site.geofence_radius_m + Math.min(fix.accuracy || 0, 50) : null
  const maxAccuracy = Number(data?.max_gps_accuracy_m) || 0
  const weak = !!fix && maxAccuracy > 0 && fix.accuracy > maxAccuracy

  const startPunch = async () => {
    if (!online) return toast.error(t('home.offline'))
    const f = fix && Date.now() - (fix.at || 0) < 60000 ? fix : await locate()
    if (!f) return
    setConfirm(mode)
  }

  const submitPunch = async () => {
    setSubmitting(true)
    try {
      const res = await api.post(mode === 'in' ? '/me/punch-in' : '/me/punch-out', { latitude: fix.latitude, longitude: fix.longitude, accuracy: fix.accuracy, notes: notes || undefined })
      ;(res.data.review_reason ? toast.warning : toast.success)(res.data.message)
      if ('vibrate' in navigator) navigator.vibrate(60)
      setConfirm(null)
      setNotes('')
      refetch({ silent: true })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSubmitting(false)
    }
  }

  const giveConsent = async (consent) => {
    try { sessionStorage.setItem('w360-consent-asked', '1') } catch { /* ignore */ }
    setConsentOpen(false)
    try {
      await api.post('/me/consent', { consent })
      if (consent) toast.success(t('home.consentThanks'))
      refetch({ silent: true })
    } catch (e) { toast.error(errorMessage(e)) }
  }

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />
  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-72 rounded-2xl" />
        <div className="grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        <Skeleton className="h-40 rounded-xl" />
      </div>
    )
  }

  const m = data.month
  const w = data.wages || {}
  const toMin = (t) => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm }
  const shiftStart = toMin(data.shift.start_time)
  const shiftEnd = toMin(data.shift.end_time)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const span = Math.max(60, shiftEnd - shiftStart)
  const pos = (min) => `${Math.min(100, Math.max(0, ((min - shiftStart) / span) * 100))}%`
  const localMin = (iso) => { if (!iso) return null; const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }
  const inMin = localMin(open?.punch_in_at || today?.punch_in_at)
  const outMin = localMin(today?.punch_out_at)
  const first = user?.name?.split(' ')[0] || data.employee.name.split(' ')[0]

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Branded greeting band (continues the navy header) — the punch card overlaps it */}
      <div className="relative -mx-4 -mt-4 overflow-hidden bg-sidebar px-4 pb-20 pt-5 text-white">
        <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-blue-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -left-10 top-10 h-40 w-40 rounded-full bg-sky-400/10 blur-3xl" />
        <p className="relative text-[13px] text-white/60">{fmtDate(now, 'EEEE, d MMMM')}</p>
        <h1 className="relative text-[22px] font-semibold tracking-[-0.02em]">{t(`common:greeting.${greetingKey(now)}`)}, {first}</h1>
      </div>

      {/* Punch card */}
      <Card className="relative !-mt-16 overflow-hidden shadow-elevated">
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-medium text-muted-foreground">{t('home.currentTime')}</p>
              <p className="mt-0.5 text-[32px] font-semibold leading-none tracking-[-0.03em] tabular">
                {fmtDate(now, 'hh:mm')}<span className="ml-1 text-base font-medium text-muted-foreground">{fmtDate(now, 'a')}</span>
              </p>
            </div>
            {open ? <StatusBadge status="working" />
              : done ? <StatusBadge status="completed" label={t('home.dayComplete')} />
                : <StatusBadge status="not_punched" />}
          </div>

          {/* Shift timeline */}
          <div className="mt-5">
            <div className="relative h-2 rounded-full bg-muted">
              {inMin !== null && (
                <div className={cn('absolute inset-y-0 rounded-full', done ? 'bg-chart-1/70' : 'bg-success')}
                  style={{ left: pos(inMin), width: `calc(${pos(outMin ?? nowMin)} - ${pos(inMin)})` }} />
              )}
              {!done && <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground shadow" style={{ left: pos(nowMin) }} />}
            </div>
            <div className="mt-1.5 flex justify-between text-[11.5px] text-muted-foreground tabular">
              <span>{data.shift.start_time}</span>
              <span className="truncate px-2">{t('home.shiftName', { name: data.shift.name })}</span>
              <span>{data.shift.end_time}</span>
            </div>
          </div>

          {done ? (
            <div className="mt-5 flex items-center gap-3 rounded-lg border bg-muted/40 p-3.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
              <div className="text-[13px]">
                <p className="font-semibold">{t('home.doneTitle')}</p>
                <p className="text-muted-foreground">{t('home.doneDetail', { in: fmtTime(today.punch_in_at), out: fmtTime(today.punch_out_at), worked: minutesToHM(today.worked_minutes) })}</p>
              </div>
            </div>
          ) : (
            <>
              <Button size="lg" onClick={startPunch} disabled={!site} loading={locating || submitting}
                variant={mode === 'in' ? 'default' : 'outline'}
                className={cn('mt-5 h-[52px] w-full rounded-xl text-[15px] font-semibold', mode === 'out' && 'border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive')}>
                {!locating && (mode === 'in' ? <LogIn /> : <LogOut />)}
                {locating ? t('home.locating') : mode === 'in' ? t('home.punchIn') : t('home.punchOut')}
              </Button>
              {open && (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-muted-foreground"><Timer className="h-3.5 w-3.5" />{t('home.onShiftFor')} <b className="font-semibold text-foreground"><Elapsed since={open.punch_in_at} now={now} /></b></p>
              )}
            </>
          )}
        </div>

        {/* Location status */}
        {!done && (
          <div className={cn('flex items-center gap-2.5 border-t px-5 py-3 text-[12.5px]',
            geoError ? 'bg-destructive/5 text-destructive' : inside === false || weak ? 'bg-warning/5 text-warning' : 'text-muted-foreground')}>
            {geoError || weak ? <AlertTriangle className="h-4 w-4 shrink-0" /> : inside ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <LocateFixed className="h-4 w-4 shrink-0" />}
            <span className="min-w-0 flex-1">
              {!site ? t('home.notAssigned')
                : geoError ? geoError
                  : fix ? (distance !== null ? t(inside ? 'home.atSite' : 'home.outsideSite', { site: site.name, distance: num(distance), accuracy: fix.accuracy }) : t('home.gpsOnly', { accuracy: fix.accuracy }))
                    : t('home.verifiedOnPunch')}
              {weak && !geoError && <b className="font-semibold"> · {t('confirm.weakGps')}</b>}
            </span>
            {site && !locating && <button onClick={locate} className="-my-2 shrink-0 rounded-md px-2 py-2 font-medium text-primary">{geoError ? t('common:actions.retry') : t('home.check')}</button>}
          </div>
        )}
      </Card>

      {/* Today */}
      <Card className="grid grid-cols-3 divide-x">
        {[
          [t('home.punchedIn'), fmtTime(today?.punch_in_at)],
          [t('home.punchedOut'), fmtTime(today?.punch_out_at)],
          [t('home.worked'), today?.punch_out_at ? minutesToHM(today.worked_minutes) : open ? <Elapsed since={open.punch_in_at} now={now} /> : '—'],
        ].map(([l, v]) => (
          <div key={l} className="min-w-0 px-2 py-3 text-center">
            <p className="truncate text-[11.5px] text-muted-foreground">{l}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular">{v}</p>
          </div>
        ))}
      </Card>
      {today && (today.late_minutes > 0 || today.overtime_minutes > 0 || today.approval_status === 'pending') && (
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          {today.approval_status === 'pending' && <StatusBadge status="pending" label={t('home.awaitingApproval')} />}
          {today.late_minutes > 0 && <span>{t('home.lateBy', { minutes: today.late_minutes })}</span>}
          {today.overtime_minutes > 0 && <span>· {t('home.overtime', { time: minutesToHM(today.overtime_minutes) })}</span>}
        </div>
      )}

      {/* Wages — day basis (हजेरी) */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4">
          <p className="text-[14px] font-semibold">{t('home.wagesTitle')}</p>
          <Link to="/app/salary" className="text-[12.5px] font-medium text-primary">{t('home.wagesView')}</Link>
        </div>
        <div className="mt-3 grid grid-cols-3 divide-x border-y">
          <div className="px-2 py-3 text-center">
            <p className="text-[11px] text-muted-foreground">{t('home.dailyRate')}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular">{money(w.rate)}</p>
          </div>
          <div className="px-2 py-3 text-center">
            <p className="text-[11px] text-muted-foreground">{t('home.todayWage')}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular text-success">{money(w.today?.amount)}</p>
          </div>
          <div className="px-2 py-3 text-center">
            <p className="text-[11px] text-muted-foreground">{t('home.unpaid')}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular">{money(w.unpaid)}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-[12px] text-muted-foreground">
          <span>{w.last_settled_to ? t('home.paidTill', { date: fmtDate(w.last_settled_to, 'd MMM yyyy') }) : t('home.notPaidYet')}</span>
          <span className="tabular">{t('home.monthEarned', { amount: money(m.earned) })}</span>
        </div>
      </Card>
      <Link to="/app/salary?tab=advances" className="block"><Card className="flex items-center justify-between p-4 transition-colors hover:bg-accent/40">
        <div>
          <p className="text-[12px] text-muted-foreground">{t('home.advanceBalance')}</p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t('home.recoveredFromSalary')}</p>
        </div>
        <p className="text-[18px] font-semibold tabular">{money(data.outstanding_advance)}</p>
      </Card></Link>

      {/* Site */}
      {site && (
        <Card className="overflow-hidden">
          <div className="flex items-start gap-3 p-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground"><MapPin className="h-4 w-4" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] text-muted-foreground">{t('home.assignedSite')}</p>
              <p className="truncate text-[14px] font-semibold">{site.name}</p>
              <p className="truncate text-[12px] text-muted-foreground">{site.client_name ? `${site.client_name} · ` : ''}{t('home.radius', { radius: site.geofence_radius_m })}</p>
            </div>
          </div>
          {site.latitude && (
            <MapView height={170} className="rounded-none border-x-0 border-b-0" sites={[site]}
              markers={fix ? [{ id: 'me', lat: fix.latitude, lng: fix.longitude, label: t('home.youAreHere'), sub: `±${fix.accuracy} m`, tone: inside === false ? 'warning' : 'success' }] : []} />
          )}
        </Card>
      )}

      {/* Month */}
      <Card>
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <p className="min-w-0 truncate text-[14px] font-semibold">{t('home.monthSummary', { month: fmtDate(now, 'MMMM') })}</p>
          <Link to="/app/attendance" className="-my-2 shrink-0 py-2 text-[12.5px] font-medium text-primary">{t('home.viewHistory')}</Link>
        </div>
        <div className="mt-3 grid grid-cols-4 divide-x border-y">
          {[['present', m.present], ['half_day', m.half_day], ['absent', m.absent], ['late', m.late]].map(([k, v]) => (
            <div key={k} className="min-w-0 px-1 py-3 text-center">
              <p className={cn('text-[17px] font-semibold tabular', k === 'absent' && v > 0 && 'text-destructive')}>{v}</p>
              <p className="truncate text-[11px] text-muted-foreground">{t(`common:status.${k}`)}</p>
            </div>
          ))}
        </div>
        <div className="px-4 pb-3 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
            <span>{t('home.hoursLast7')}</span>
            <span className="tabular">{(m.overtime_hours > 0 ? t('home.hoursMonth', { hours: num(m.hours, 1), ot: num(m.overtime_hours, 1) }) : t('home.hoursMonthNoOt', { hours: num(m.hours, 1) }))}</span>
          </div>
          {data.week.some((d) => d.hours > 0)
            && <Bars data={data.week} xKey="date" height={120} xFormatter={(d) => fmtDate(d, 'EEE')} series={[{ key: 'hours', name: t('home.hours') }]} />}
        </div>
      </Card>

      {/* Punch confirmation */}
      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{confirm === 'in' ? t('confirm.titleIn') : t('confirm.titleOut')}</DialogTitle>
            <DialogDescription>{t('confirm.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="rounded-lg border bg-muted/30 p-3 text-[13px]">
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">{t('confirm.site')}</span><b className="min-w-0 text-right">{site?.name}</b></div>
              <div className="mt-1.5 flex justify-between gap-3"><span className="text-muted-foreground">{t('confirm.distance')}</span><b>{distance !== null ? `${num(distance)} m` : t('confirm.unknown')}</b></div>
              <div className="mt-1.5 flex justify-between gap-3"><span className="text-muted-foreground">{t('confirm.accuracy')}</span><b className={cn(weak && 'text-warning')}>±{fix?.accuracy} m</b></div>
            </div>
            {(inside === false || weak) && (() => {
              const strict = data.geofence_mode === 'strict'
              // Direct punching (default): nothing waits for approval — just inform that the location is recorded
              const direct = !strict && !data.punch_requires_approval
              const mode = strict ? 'Strict' : direct ? 'Direct' : 'Flag'
              const key = inside === false && weak ? `both${mode}` : weak ? `weak${mode}` : `outside${mode}`
              return (
                <div className={cn('rounded-lg border p-3 text-[13px]', strict ? 'border-destructive/30 bg-destructive/10 text-destructive' : direct ? 'bg-muted/40 text-muted-foreground' : 'border-warning/30 bg-warning/10 text-warning')}>
                  <div className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{t(`confirm.${key}`, { accuracy: fix?.accuracy, distance: num(distance ?? 0) })}</span>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="ml-6 mt-2.5 h-9 bg-card" loading={locating} onClick={locate}>
                    {!locating && <RefreshCw />}{t('confirm.refreshLocation')}
                  </Button>
                </div>
              )
            })()}
            <Field label={t('confirm.note')}><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={inside === false ? t('confirm.notePhOutside') : t('confirm.notePh')} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setConfirm(null)}>{t('common:actions.cancel')}</Button>
            <Button variant={confirm === 'in' ? 'default' : 'destructive'} className="h-11 sm:h-9" loading={submitting} onClick={submitPunch}>{confirm === 'in' ? t('confirm.punchInNow') : t('confirm.punchOutNow')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={consentOpen} onOpenChange={(o) => { if (!o) giveConsent(false) }} title={t('consent.title')}
        description={t('consent.description')}
        confirmLabel={t('consent.allow')} onConfirm={() => giveConsent(true)}>
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-success" />{t('consent.footnote')}</p>
      </ConfirmDialog>
    </div>
  )
}
