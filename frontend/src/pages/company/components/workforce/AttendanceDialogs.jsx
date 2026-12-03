import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/context/AuthContext'
import { AlertTriangle, Check, MapPin, Pencil, X } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { cn, fmtDate, fmtDateTime, fmtTime, minutesToHM, money, today } from '@/lib/utils'
import { useMutation } from '@/hooks/useMutation'
import { Button } from '@/components/ui/button'
import { StatusBadge, Badge } from '@/components/ui/badge'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Avatar, ErrorState, KV, Skeleton } from '@/components/ui/misc'
import MapView from '@/components/map/MapView'
import { ATTENDANCE_STATUSES, useLookups } from './useLookups'

// HH:mm in the company's timezone — the API interprets entered times in that timezone.
const hm = (iso, timeZone) => {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(iso))
  } catch {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
  }
}

export function FenceBadge({ within, distance }) {
  const { t } = useTranslation('workforce')
  if (within === null || within === undefined) return <span className="text-xs text-muted-foreground">—</span>
  return within
    ? <Badge tone="success"><MapPin className="h-3 w-3" />{distance != null ? `${distance}m` : t('fence.inside')}</Badge>
    : <Badge tone="danger"><AlertTriangle className="h-3 w-3" />{distance != null ? `${distance}m` : t('fence.outside')}</Badge>
}

/** Approve / reject with optional note. */
export function ReviewDialog({ open, onOpenChange, decision, title, onConfirm, loading }) {
  const { t } = useTranslation('workforce')
  const [note, setNote] = useState('')
  useEffect(() => { if (open) setNote('') }, [open])
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="sm" title={title || (decision === 'approved' ? t('common:actions.approve') : t('common:actions.reject'))} loading={loading}
      submitLabel={decision === 'approved' ? t('common:actions.approve') : t('common:actions.reject')} submitVariant={decision === 'approved' ? 'success' : 'destructive'}
      onSubmit={() => onConfirm(note)}>
      <Field label={t('review.note')} hint={t('review.noteHint')}>
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
      </Field>
    </FormDialog>
  )
}

/** Detail view with GPS trail. */
export function AttendanceDetailDialog({ id, open, onOpenChange, onChanged, onEdit }) {
  const { t } = useTranslation('workforce')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [review, setReview] = useState(null)
  const m = useMutation()

  const load = () => {
    setError(null)
    api.get(`/company/attendance/${id}`).then((r) => setData(r.data)).catch((e) => setError(errorMessage(e)))
  }
  useEffect(() => { if (open && id) { setData(null); load() } }, [open, id]) // eslint-disable-line react-hooks/exhaustive-deps

  const a = data?.attendance
  const locs = data?.locations || []
  const doReview = async (note) => {
    await m.run('post', `/company/attendance/${id}/review`, { decision: review, note: note || null }, { success: t(`approvals.attendance_${review}`) })
    setReview(null)
    load()
    onChanged?.()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{t('detailDialog.title')}</DialogTitle>
            <DialogDescription>{a ? `${a.employee?.name} · ${fmtDate(a.date, 'EEEE, dd MMM yyyy')}` : t('common:common.loading')}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {error ? <ErrorState message={error} onRetry={load} /> : !a ? (
              <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
                <div>
                  <div className="mb-3 flex items-center gap-3">
                    <Avatar name={a.employee?.name} className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{a.employee?.name}</p>
                      <p className="text-xs text-muted-foreground">{a.employee?.employee_code} · {a.employee?.designation}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1"><StatusBadge status={a.status} /><StatusBadge status={a.approval_status} /></div>
                  </div>
                  <div className="divide-y rounded-xl border px-4">
                    <KV label={t('common:common.site')}>{a.site?.name}</KV>
                    <KV label={t('form.shift')}>{a.shift ? `${a.shift.name} (${a.shift.start_time?.slice(0, 5)}–${a.shift.end_time?.slice(0, 5)})` : t('form.companyDefault')}</KV>
                    <KV label={t('att.punchIn')}>{fmtTime(a.punch_in_at)}</KV>
                    <KV label={t('att.punchOut')}>{a.punch_out_at ? fmtTime(a.punch_out_at) : a.punch_in_at ? <StatusBadge status="working" /> : '—'}</KV>
                    <KV label={t('att.worked')}>{minutesToHM(a.worked_minutes)}</KV>
                    <KV label={t('pay.overtimeAdded')}>{a.overtime_amount > 0 ? `${money(a.overtime_amount)}${a.overtime_minutes ? ` · ${minutesToHM(a.overtime_minutes)}` : ''}` : t('pay.none')}</KV>
                    <KV label={t('pay.dayWage')}>{a.wage_override != null ? <span>{money(a.wage_override)} <span className="text-xs font-normal text-muted-foreground">({t('pay.custom')})</span></span> : t('pay.automatic')}</KV>
                    <KV label={t('detailDialog.lateEarly')}>{a.late_minutes}m / {a.early_leave_minutes}m</KV>
                    <KV label={t('detailDialog.fence')}><span className="inline-flex gap-1.5"><FenceBadge within={a.punch_in_within_fence} distance={a.punch_in_distance_m} /><FenceBadge within={a.punch_out_within_fence} distance={a.punch_out_distance_m} /></span></KV>
                    <KV label={t('pl.labourCost')}>{money(a.labour_cost)}</KV>
                    <KV label={t('detailDialog.source')}>{t(`detailDialog.sources.${a.source}`)}{a.auto_closed && ` · ${t('approvals.autoClosed')}`}</KV>
                  </div>
                  {a.wage_note && <p className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs"><b>{t('pay.wageNote')}:</b> {a.wage_note}</p>}
                  {a.notes && <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{a.notes}</p>}
                </div>
                <div className="space-y-3">
                  <MapView height={260}
                    sites={a.site?.latitude ? [a.site] : []}
                    path={locs.map((l) => [l.latitude, l.longitude])}
                    markers={locs.map((l) => ({
                      id: l.id, lat: l.latitude, lng: l.longitude, label: t(`map.type.${l.type}`), radius: l.type === 'ping' ? 4 : 7,
                      sub: `${fmtDateTime(l.recorded_at)}${l.distance_m != null ? ` · ${t('map.fromSite', { m: l.distance_m })}` : ''}${l.accuracy_m ? ` · ±${Math.round(l.accuracy_m)}m` : ''}`,
                      tone: l.within_fence === false ? 'danger' : l.type === 'punch_out' ? 'primary' : l.type === 'ping' ? 'info' : 'success',
                    }))} />
                  <div className="max-h-48 overflow-y-auto rounded-xl border scrollbar-thin">
                    {locs.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">{t('detailDialog.noPoints')}</p>}
                    {locs.map((l) => (
                      <div key={l.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-3 py-2 text-xs last:border-0">
                        <span className="font-medium">{t(`map.type.${l.type}`)}</span>
                        <span className="text-muted-foreground tabular">{fmtTime(l.recorded_at)}</span>
                        <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">{l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}</span>
                        <FenceBadge within={l.within_fence} distance={l.distance_m} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </DialogBody>
          {a && (
            <DialogFooter>
              <Button variant="outline" onClick={() => onEdit?.(a)}><Pencil />{t('common:actions.edit')}</Button>
              {a.approval_status !== 'rejected' && <Button variant="outline" className="text-destructive" onClick={() => setReview('rejected')}><X />{t('common:actions.reject')}</Button>}
              {a.approval_status !== 'approved' && <Button variant="success" onClick={() => setReview('approved')}><Check />{t('common:actions.approve')}</Button>}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ReviewDialog open={!!review} onOpenChange={(v) => !v && setReview(null)} decision={review} loading={m.loading} onConfirm={doReview}
        title={review === 'approved' ? t('approvals.approveAttendance') : t('approvals.rejectAttendance')} />
    </>
  )
}

/** Manual create (attendance = null) or edit. */
export function AttendanceFormDialog({ open, onOpenChange, attendance, onSaved, defaultEmployeeId }) {
  const { t } = useTranslation('workforce')
  const { user } = useAuth()
  const tz = user?.company?.timezone
  const isEdit = !!attendance
  const { sites, employees } = useLookups()
  const blank = { employee_id: defaultEmployeeId || '', date: today(), site_id: '', status: 'present', punch_in_time: '', punch_out_time: '', notes: '', wage_override: '', ot_hours: '', ot_amount: '', wage_note: '' }
  const [rate, setRate] = useState(null)
  const [f, setF] = useState(blank)
  const m = useMutation()

  useEffect(() => {
    if (!open) return
    m.setErrors({})
    setF(attendance ? {
      ...blank, employee_id: attendance.employee_id, date: attendance.date, site_id: attendance.site_id ?? '', status: attendance.status,
      punch_in_time: hm(attendance.punch_in_at, tz), punch_out_time: hm(attendance.punch_out_at, tz), notes: '',
      wage_override: attendance.wage_override ?? '', ot_hours: attendance.overtime_minutes ? +(attendance.overtime_minutes / 60).toFixed(2) : '',
      ot_amount: attendance.overtime_amount > 0 ? attendance.overtime_amount : '', wage_note: attendance.wage_note || '',
    } : blank)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, attendance])
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))

  // Show the worker's daily rate as the automatic wage
  useEffect(() => {
    setRate(null)
    if (!open || !f.employee_id) return
    api.get(`/company/employees/${f.employee_id}`).then((r) => {
      const sal = r.data.employee?.salary
      if (sal) setRate(sal.wage_type === 'daily' ? Number(sal.daily_rate) : null)
    }).catch(() => {})
  }, [open, f.employee_id])

  const submit = async () => {
    const { ot_hours, ot_amount, wage_override, wage_note, ...rest } = f
    const body = {
      ...rest, site_id: f.site_id || null, punch_in_time: f.punch_in_time || null, punch_out_time: f.punch_out_time || null,
      wage_override: wage_override === '' ? null : Number(wage_override),
      overtime_hours: ot_hours === '' ? 0 : Number(ot_hours),
      overtime_amount: ot_amount === '' ? null : Number(ot_amount),
      wage_note: wage_note || null,
    }
    const res = isEdit
      ? await m.run('put', `/company/attendance/${attendance.id}`, body, { success: t('attForm.updated') })
      : await m.run('post', '/company/attendance', body, { success: t('attForm.recorded') })
    onOpenChange(false)
    onSaved?.(res)
  }
  const timed = ['present', 'late', 'overtime', 'half_day'].includes(f.status)

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} loading={m.loading} onSubmit={submit}
      title={isEdit ? t('attForm.editTitle') : t('attForm.manualTitle')}
      description={isEdit ? `${attendance.employee?.name || ''} · ${fmtDate(attendance.date)}` : t('attForm.manualText')}
      submitLabel={isEdit ? t('common:actions.saveChanges') : t('attForm.record')}>
      <div className="grid gap-3 sm:grid-cols-2">
        {!isEdit && (
          <>
            <Field label={t('common:common.employee')} required error={m.errors.employee_id} className="sm:col-span-2">
              <Select value={f.employee_id} onChange={set('employee_id')} placeholder={t('attForm.selectEmployee')} required>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.employee_code}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.date')} required error={m.errors.date}><Input type="date" max={today()} value={f.date} onChange={set('date')} required /></Field>
          </>
        )}
        <Field label={t('common:common.status')} required error={m.errors.status}>
          <Select value={f.status} onChange={set('status')}>{ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select>
        </Field>
        <Field label={t('common:common.site')} error={m.errors.site_id} className={cn(isEdit && 'sm:col-span-1')}>
          <Select value={f.site_id} onChange={set('site_id')} placeholder={t('attForm.assignedSite')}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        </Field>
        {timed && (
          <>
            <Field label={t('att.punchIn')} error={m.errors.punch_in_time} hint={t('attForm.timesHint')}><Input type="time" value={f.punch_in_time} onChange={set('punch_in_time')} /></Field>
            <Field label={t('att.punchOut')} error={m.errors.punch_out_time}><Input type="time" value={f.punch_out_time} onChange={set('punch_out_time')} /></Field>
          </>
        )}
        <div className="rounded-xl border bg-muted/30 p-3 sm:col-span-2">
          <p className="text-[13px] font-semibold">{t('pay.sectionTitle')}</p>
          <p className="mb-3 mt-0.5 text-xs text-muted-foreground">{t('pay.sectionText')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('pay.dayWageLabel')} error={m.errors.wage_override} hint={rate ? t('pay.dayWageHintRate', { rate: money(rate) }) : t('pay.dayWageHint')}>
              <Input type="number" inputMode="decimal" min="0" step="0.01" value={f.wage_override} onChange={set('wage_override')} placeholder={rate ? `${money(rate)} (${t('pay.automatic')})` : t('pay.automatic')} />
            </Field>
            <Field label={t('pay.otHours')} error={m.errors.overtime_hours}>
              <Input type="number" inputMode="decimal" min="0" max="24" step="0.25" value={f.ot_hours} onChange={set('ot_hours')} placeholder="0" />
            </Field>
            <Field label={t('pay.otAmount')} error={m.errors.overtime_amount} hint={t('pay.otAmountHint')}>
              <Input type="number" inputMode="decimal" min="0" step="0.01" value={f.ot_amount} onChange={set('ot_amount')} placeholder={t('pay.suggested')} />
            </Field>
            <Field label={t('pay.wageNote')} error={m.errors.wage_note} className="sm:col-span-3">
              <Input value={f.wage_note} onChange={set('wage_note')} maxLength={200} placeholder={t('pay.wageNotePh')} />
            </Field>
          </div>
          {m.errors.date && <p className="mt-2 text-xs font-medium text-destructive">{m.errors.date}</p>}
        </div>
        <Field label={t('attForm.reasonNote')} required error={m.errors.notes} className="sm:col-span-2" hint={t('attForm.reasonHint')}>
          <Textarea rows={2} value={f.notes} onChange={set('notes')} required maxLength={255} />
        </Field>
      </div>
    </FormDialog>
  )
}
