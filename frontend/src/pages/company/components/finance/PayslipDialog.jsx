import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Lock, Minus, Plus, Printer, RotateCcw, Save, Trash2, Wallet } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, minutesToHM, money, num, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/ui/badge'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { ErrorState, Skeleton } from '@/components/ui/misc'
import { MethodSelect, methodLabel } from './shared'

const PRINT_CSS = `@media print {
  body * { visibility: hidden !important; }
  #payslip-print, #payslip-print * { visibility: visible !important; }
  #payslip-print { position: absolute; inset: 0; width: 100%; padding: 24px; background: #fff; color: #0f172a; }
  .no-print { display: none !important; }
}`

function Row({ label, value, strong, tone }) {
  return (
    <div className={cn('flex items-center justify-between gap-4 py-1.5 text-[13px]', strong && 'font-semibold')}>
      <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
      <span className={cn('tabular', tone === 'neg' && 'text-destructive', tone === 'pos' && 'text-success')}>{value}</span>
    </div>
  )
}

export default function PayslipDialog({ payrollId, open, onOpenChange, onChanged }) {
  const { t } = useTranslation('finance')
  const { user } = useAuth()
  const { data: p, loading, error, refetch, setData } = useApi(open && payrollId ? `/company/payroll/${payrollId}` : null, { enabled: !!(open && payrollId) })
  const m = useMutation()
  const [adj, setAdj] = useState([]) // [{ kind: 'bonus' | 'deduction', label, amount }]
  const [pay, setPay] = useState(null)
  const [confirm, setConfirm] = useState(null)

  // Adjustments saved on the settlement → editable rows (positive = bonus, negative = deduction)
  useEffect(() => {
    if (p) setAdj((p.adjustments || []).map((a) => ({ kind: a.amount >= 0 ? 'bonus' : 'deduction', label: a.label, amount: String(Math.abs(a.amount)) })))
  }, [p])
  useEffect(() => { if (!open) { setPay(null); setConfirm(null); setData(null) } }, [open, setData])

  const done = (data) => { if (data) setData(data); onChanged?.() }

  const saved = (p?.adjustments || []).map((a) => `${a.label}|${a.amount}`).join(';')
  const edited = adj.map((a) => `${a.label.trim()}|${(a.kind === 'bonus' ? 1 : -1) * (Number(a.amount) || 0)}`).join(';')
  const adjValid = adj.every((a) => a.label.trim() && Number(a.amount) > 0)
  const addLine = (kind) => setAdj((rows) => [...rows, { kind, label: '', amount: '' }])
  const setLine = (i, patch) => setAdj((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const saveAdjustments = async () => done(await m.run('put', `/company/payroll/${p.id}`, {
    adjustments: adj.map((a) => ({ label: a.label.trim(), amount: (a.kind === 'bonus' ? 1 : -1) * Number(a.amount) })),
  }, { success: t('payslip.toast.recalculated') }))
  const finalize = async () => { done(await m.run('post', `/company/payroll/${p.id}/finalize`, {}, { success: t('payslip.toast.finalized') })); setConfirm(null) }
  const reopen = async () => { done(await m.run('post', `/company/payroll/${p.id}/reopen`, {}, { success: t('payslip.toast.reopened') })); setConfirm(null) }
  const submitPay = async (e) => {
    e.preventDefault()
    done(await m.run('post', `/company/payroll/${p.id}/pay`, { ...pay, amount: Number(pay.amount) }, { success: t('payslip.toast.paid') }))
    setPay(null)
  }

  const earnings = p?.items?.filter((i) => i.type === 'earning') || []
  const deductions = p?.items?.filter((i) => i.type === 'deduction') || []
  const isDraft = p?.status === 'draft'
  // Payslip lines are labelled by code so they follow the selected language
  const itemLabel = (i) => {
    if (i.code === 'ADVANCE' || i.code === 'OTHER') return t(`payslip.items.${i.code}`)
    if (i.code === 'BASIC' && i.meta) return t('payslip.items.BASIC', { days: num(i.meta.days, 1), rate: money(i.meta.rate) })
    if (i.code === 'OT' && i.meta) return t('payslip.items.OT', { hours: num(i.meta.hours, 1) })
    return i.label // older rows without meta
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <style>{PRINT_CSS}</style>
        <DialogHeader className="no-print">
          <DialogTitle className="flex items-center gap-2">{t('payslip.title')} {p && <StatusBadge status={p.status} />}</DialogTitle>
          <DialogDescription>{p ? `${p.employee?.name} · ${fmtDate(p.period_start, 'd MMM')} – ${fmtDate(p.period_end, 'd MMM yyyy')}` : t('common:common.loading')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {error && <ErrorState message={error} onRetry={refetch} />}
          {loading && !p && <div className="space-y-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>}
          {p && (
            <div id="payslip-print" className="space-y-5">
              {/* Header (print-visible) */}
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-muted/30 p-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">{user?.company?.name}</p>
                  <p className="mt-1 text-base font-semibold">{p.employee?.name}</p>
                  <p className="text-xs text-muted-foreground">{p.employee?.employee_code} · {p.employee?.designation || '—'}</p>
                </div>
                <div className="text-xs text-muted-foreground sm:text-right">
                  <p className="font-medium text-foreground">{t('payslip.period')}</p>
                  <p>{fmtDate(p.period_start)} – {fmtDate(p.period_end)}</p>
                  <p className="mt-1">{p.wage_type === 'daily' ? t('payslip.dailyWage', { amount: money(p.rate) }) : t('payslip.monthlySalary', { amount: money(p.rate) })}</p>
                </div>
              </div>

              {/* Attendance breakdown */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {[
                  ['present', p.present_days], ['halfDays', p.half_days], ['paidLeave', p.paid_leave_days],
                  ['holidays', p.holiday_days], ['absent', p.absent_days], ['payable', p.payable_days],
                ].map(([l, v]) => (
                  <div key={l} className={cn('rounded-lg border p-2.5 text-center', l === 'payable' && 'border-primary/30 bg-primary/5')}>
                    <p className="text-lg font-semibold tabular">{num(v, 1)}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{t(`payslip.days.${l}`)}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('payslip.workedLine', { worked: minutesToHM(p.worked_minutes), ot: minutesToHM(p.overtime_minutes) })}</p>
              <p className="no-print -mt-3 text-[11.5px] text-muted-foreground/80">{t('payslip.otNote')}</p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border p-4">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('payslip.earnings')}</p>
                  {earnings.map((i) => <Row key={i.id} label={itemLabel(i)} value={money(i.amount)} />)}
                  <div className="mt-1 border-t pt-1"><Row label={t('payslip.gross')} value={money(p.gross_earnings)} strong /></div>
                </div>
                <div className="rounded-xl border p-4">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('payslip.deductions')}</p>
                  {deductions.length ? deductions.map((i) => <Row key={i.id} label={itemLabel(i)} value={`− ${money(i.amount)}`} tone="neg" />) : <p className="py-1.5 text-[13px] text-muted-foreground">{t('payslip.noDeductions')}</p>}
                  <div className="mt-1 border-t pt-1"><Row label={t('payslip.totalDeductions')} value={`− ${money(p.advance_deduction + p.other_deductions)}`} strong /></div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary p-4 text-primary-foreground">
                <div>
                  <p className="text-xs opacity-80">{t('payslip.net')}</p>
                  <p className="text-2xl font-semibold tabular">{money(p.net_payable)}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="opacity-80">{t('payslip.paid', { amount: money(p.paid_amount) })}</p>
                  <p className="font-semibold">{t('payslip.outstanding', { amount: money(p.outstanding) })}</p>
                </div>
              </div>

              {p.recoveries?.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('payslip.recoveries')}</p>
                  <div className="divide-y rounded-xl border">
                    {p.recoveries.map((r) => (
                      <div key={r.id} className="flex justify-between px-4 py-2 text-[13px]">
                        <span className="text-muted-foreground">{t('payslip.recoveryLine', { amount: money(r.advance?.amount), date: fmtDate(r.advance?.given_on) })}</span>
                        <span className="font-medium tabular">{money(r.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {p.payments?.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('payslip.payments')}</p>
                  <div className="divide-y rounded-xl border">
                    {p.payments.map((x) => (
                      <div key={x.id} className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]">
                        <span>{fmtDate(x.paid_on)} <span className="text-muted-foreground">· {methodLabel(x.payment_method)}{x.reference ? ` · ${x.reference}` : ''}</span></span>
                        <span className="font-medium tabular text-success">{money(x.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isDraft ? (
                <div className="no-print rounded-xl border border-dashed p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{t('payslip.adjust')}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{t('payslip.adjustHint')}</p>
                    </div>
                  </div>
                  {adj.length === 0 && <p className="mb-3 rounded-lg bg-muted/50 px-3 py-2.5 text-center text-[12.5px] text-muted-foreground">{t('payslip.noAdjustments')}</p>}
                  <div className="space-y-2.5">
                    {adj.map((a, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className={cn('mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md', a.kind === 'bonus' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive')} title={t(`payslip.${a.kind}`)}>
                          {a.kind === 'bonus' ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                        </span>
                        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_6.5rem]">
                          <Input value={a.label} maxLength={80} onChange={(e) => setLine(i, { label: e.target.value })} placeholder={a.kind === 'bonus' ? t('payslip.bonusPh') : t('payslip.deductionPh')} aria-label={t('payslip.lineLabel')} />
                          <Input type="number" inputMode="decimal" min="0" step="1" value={a.amount} onChange={(e) => setLine(i, { amount: e.target.value })} placeholder="₹" aria-label={t('common:common.amount')} />
                        </div>
                        <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={t('common:actions.remove')}
                          onClick={() => setAdj((rows) => rows.filter((_, j) => j !== i))}><Trash2 /></Button>
                      </div>
                    ))}
                  </div>
                  {m.errors.adjustments && <p className="mt-2 text-xs font-medium text-destructive">{m.errors.adjustments}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => addLine('bonus')}><Plus />{t('payslip.addBonus')}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => addLine('deduction')}><Minus />{t('payslip.addDeduction')}</Button>
                    <Button type="button" size="sm" className="ml-auto" onClick={saveAdjustments} loading={m.loading} disabled={saved === edited || !adjValid}><Save />{t('payslip.saveAdjust')}</Button>
                  </div>
                </div>
              ) : (
                <p className="no-print flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-[12.5px] text-muted-foreground"><Lock className="h-3.5 w-3.5 shrink-0" />{p.paid_amount > 0 ? t('payslip.lockedPaid') : t('payslip.lockedReopen')}</p>
              )}

              {pay && (
                <form onSubmit={submitPay} className="no-print space-y-3 rounded-xl border border-primary/30 bg-primary/[0.03] p-4">
                  <p className="text-sm font-semibold">{t('payslip.recordTitle')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t('common:common.amount')} required error={m.errors.amount}><Input type="number" min="0.01" step="0.01" max={p.outstanding} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required /></Field>
                    <Field label={t('payslip.paidOn')} required error={m.errors.paid_on}><Input type="date" value={pay.paid_on} max={today()} onChange={(e) => setPay({ ...pay, paid_on: e.target.value })} required /></Field>
                    <Field label={t('common:common.method')} required><MethodSelect value={pay.payment_method} onChange={(v) => setPay({ ...pay, payment_method: v })} /></Field>
                    <Field label={t('shared.referenceUtr')} error={m.errors.reference}><Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder={t('common:common.optional')} /></Field>
                  </div>
                  <Field label={t('common:common.notes')}><Input value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} placeholder={t('common:common.optional')} /></Field>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button type="button" variant="outline" onClick={() => setPay(null)}>{t('common:actions.cancel')}</Button>
                    <Button type="submit" loading={m.loading}><CheckCircle2 />{t('payslip.savePayment')}</Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </DialogBody>
        {p && (
          <DialogFooter className="no-print sm:justify-between">
            <Button variant="ghost" onClick={() => window.print()}><Printer />{t('common:actions.print')}</Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {isDraft && <Button onClick={() => setConfirm('finalize')}><Lock />{t('payslip.finalize')}</Button>}
              {!isDraft && p.paid_amount <= 0 && <Button variant="outline" onClick={() => setConfirm('reopen')}><RotateCcw />{t('payslip.reopen')}</Button>}
              {!isDraft && p.outstanding > 0 && !pay && (
                <Button onClick={() => setPay({ amount: p.outstanding.toFixed(2), paid_on: today(), payment_method: 'bank_transfer', reference: '', notes: '' })}><Wallet />{t('payslip.recordPayment')}</Button>
              )}
            </div>
          </DialogFooter>
        )}
        <ConfirmDialog open={confirm === 'finalize'} onOpenChange={() => setConfirm(null)} title={t('payslip.confirmFinalize')}
          description={t('payslip.confirmFinalizeText')} confirmLabel={t('payslip.finalize')} loading={m.loading} onConfirm={finalize} />
        <ConfirmDialog open={confirm === 'reopen'} onOpenChange={() => setConfirm(null)} title={t('payslip.confirmReopen')}
          description={t('payslip.confirmReopenText')} confirmLabel={t('payslip.reopen')} loading={m.loading} onConfirm={reopen} />
      </DialogContent>
    </Dialog>
  )
}
