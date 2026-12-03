import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarClock, Lock, Pencil, Save } from 'lucide-react'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/misc'

const STATUSES = ['present', 'half_day', 'absent', 'on_leave', 'holiday']
const FRACTION = { present: 1, late: 1, half_day: 0.5, absent: 0, on_leave: 0, holiday: 0 }
const CHIP = {
  present: 'border-success/40 bg-success/10 text-success',
  half_day: 'border-info/40 bg-info/10 text-info',
  absent: 'border-destructive/40 bg-destructive/10 text-destructive',
  on_leave: 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300',
  holiday: 'border-border bg-muted text-foreground',
}

/** Map any stored status to one of the editable chips. */
const chipFor = (c) => {
  if (!c) return 'present'
  if (c.status === 'working' || c.status === 'late' || c.status === 'overtime') return 'present'
  return STATUSES.includes(c.status) ? c.status : 'present'
}

/**
 * Edit one worker-day in the हजेरी register: status, a custom wage for the day, and overtime (hours + pay).
 * `day` = { employee:{id,name}, rate, date, cell, lock?:{id, from, to, status} }
 */
export default function DayEditDialog({ day, open, onOpenChange, onSaved, onOpenSettlement }) {
  const { t } = useTranslation('finance')
  const m = useMutation()
  const cell = day?.cell
  const initial = useMemo(() => ({
    status: chipFor(cell),
    wage: cell?.wage_override != null ? String(cell.wage_override) : '',
    otHours: cell?.ot_minutes ? String(+(cell.ot_minutes / 60).toFixed(2)) : '',
    otPay: cell?.overtime_amount > 0 ? String(cell.overtime_amount) : '',
    note: cell?.wage_note || '',
  }), [cell])
  const [f, setF] = useState(initial)
  useEffect(() => { if (open) setF(initial) }, [open, initial])
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))

  if (!day) return null
  const locked = !!day.lock
  const fraction = FRACTION[f.status] ?? 1
  const auto = Math.round(day.rate * fraction)
  const total = (f.wage !== '' ? Number(f.wage) : auto) + (Number(f.otPay) || 0)
  const dirty = JSON.stringify(f) !== JSON.stringify(initial)

  const save = async (e) => {
    e.preventDefault()
    const body = { employee_id: day.employee.id, date: day.date }
    if (f.status !== initial.status) body.status = f.status
    if (f.wage !== initial.wage) body.wage_override = f.wage === '' ? null : Number(f.wage)
    if (f.otHours !== initial.otHours || f.otPay !== initial.otPay) {
      body.overtime_hours = f.otHours === '' ? 0 : Number(f.otHours)
      // empty pay = let the server suggest it from the worker's overtime rate; both empty = remove overtime
      body.overtime_amount = f.otPay === '' ? (f.otHours === '' ? 0 : undefined) : Number(f.otPay)
    }
    if (f.note !== initial.note) body.wage_note = f.note || null
    try {
      const res = await m.run('post', '/company/attendance/adjust', body, { success: t('day.saved') })
      onSaved?.(res)
      onOpenChange(false)
    } catch { /* toast + field errors shown by useMutation */ }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <Avatar name={day.employee.name} className="h-10 w-10" />
              <div className="min-w-0">
                <DialogTitle className="truncate">{day.employee.name}</DialogTitle>
                <DialogDescription className="flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" />{fmtDate(day.date, 'EEE, d MMM yyyy')} · {money(day.rate)}{t('day.perDay')}</DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-5">
            {locked ? (
              <div className="space-y-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-[13px]">
                <p className="flex items-center gap-2 font-semibold text-warning"><Lock className="h-4 w-4" />{t('day.lockedTitle')}</p>
                <p className="text-muted-foreground">{t('day.lockedText', { from: fmtDate(day.lock.from, 'd MMM'), to: fmtDate(day.lock.to, 'd MMM yyyy') })}</p>
                <div className="flex items-center justify-between border-t border-warning/20 pt-3">
                  <span className="text-muted-foreground">{t('day.dayTotal')}</span>
                  <span className="text-base font-semibold tabular text-foreground">{money(cell?.amount || 0)}</span>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => onOpenSettlement?.(day.lock.id)}>{t('day.openSettlement')}</Button>
              </div>
            ) : (
              <>
                <div>
                  <p className="mb-2 text-[13px] font-medium">{t('day.status')}</p>
                  <div className="flex flex-wrap gap-2">
                    {STATUSES.map((s) => (
                      <button key={s} type="button" onClick={() => setF((p) => ({ ...p, status: s }))} aria-pressed={f.status === s}
                        className={cn('h-10 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95',
                          f.status === s ? CHIP[s] : 'bg-card text-muted-foreground hover:bg-accent')}>
                        {t(`common:status.${s}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <Field label={<span className="flex items-center gap-1.5"><Pencil className="h-3.5 w-3.5 text-muted-foreground" />{t('day.wage')}</span>}
                  error={m.errors.wage_override || m.errors.date} hint={t('day.wageHint', { amount: money(auto) })}>
                  <Input type="number" inputMode="decimal" min="0" step="1" value={f.wage} onChange={set('wage')} placeholder={String(auto)} />
                </Field>

                <div className="rounded-xl border p-3.5">
                  <p className="mb-1 text-[13px] font-semibold">{t('day.overtime')}</p>
                  <p className="mb-3 text-[12px] text-muted-foreground">{t('day.overtimeHint')}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('day.otHours')} error={m.errors.overtime_hours}>
                      <Input type="number" inputMode="decimal" min="0" max="24" step="0.25" value={f.otHours} onChange={set('otHours')} placeholder="0" />
                    </Field>
                    <Field label={t('day.otPay')} error={m.errors.overtime_amount}>
                      <Input type="number" inputMode="decimal" min="0" step="1" value={f.otPay} onChange={set('otPay')} placeholder={t('day.otAuto')} />
                    </Field>
                  </div>
                </div>

                <Field label={t('day.note')} error={m.errors.wage_note}>
                  <Input value={f.note} onChange={set('note')} maxLength={200} placeholder={t('day.notePh')} />
                </Field>

                <div className="flex items-center justify-between rounded-xl bg-primary/[0.06] px-4 py-3">
                  <span className="text-[13px] text-muted-foreground">{t('day.dayTotal')}</span>
                  <span className="text-lg font-semibold tabular">{money(total)}</span>
                </div>
                {f.otHours !== '' && f.otPay === '' && <p className="-mt-3 text-[12px] text-muted-foreground">{t('day.otSuggested', { hours: num(Number(f.otHours), 2) })}</p>}
              </>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{locked ? t('common:actions.close') : t('common:actions.cancel')}</Button>
            {!locked && <Button type="submit" loading={m.loading} disabled={!dirty}><Save />{t('common:actions.save')}</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
