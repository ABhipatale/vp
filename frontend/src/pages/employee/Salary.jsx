import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HandCoins, Printer, ReceiptText, Wallet } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate, minutesToHM, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

/** Payroll item labels come from the server in English; translate by item code. */
function itemText(t, item) {
  const label = t(`payslip.items.${item.code}`, { defaultValue: item.label })
  // Prefer structured details from the server; fall back to parsing older labels.
  const nums = item.meta ? [item.meta.days ?? item.meta.hours, item.meta.rate]
    : (item.label.match(/[\d,]+(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ''))
  if (item.code === 'BASIC' && nums.length >= 2 && nums[0] != null) return [label, t('payslip.basicDetail', { days: num(nums[0], 1), rate: money(nums[1]) })]
  if (item.code === 'OT' && nums.length >= 2 && nums[0] != null) return [label, t('payslip.otDetail', { hours: num(nums[0], 1), rate: money(nums[1]) })]
  return [label, null]
}

function Row({ label, sub, children, className }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5 text-[13.5px]', className)}>
      <span className="min-w-0"><span className="block">{label}</span>{sub && <span className="block text-[11.5px] text-muted-foreground">{sub}</span>}</span>
      <span className="shrink-0 text-right font-medium tabular">{children}</span>
    </div>
  )
}

function Payslip({ p, onClose }) {
  const { t } = useTranslation('employee')
  if (!p) return null
  const earnings = p.items.filter((i) => i.type === 'earning')
  const deductions = p.items.filter((i) => i.type === 'deduction')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{t('payslip.title', { month: periodLabel(p) })}</DialogTitle>
          <DialogDescription>{fmtDate(p.period_start)} – {fmtDate(p.period_end)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-4 divide-x rounded-lg border text-center">
            {[['present', p.present_days], ['half', p.half_days], ['leave', p.paid_leave_days], ['holiday', p.holiday_days]].map(([k, v]) => (
              <div key={k} className="min-w-0 px-1 py-2"><p className="font-semibold tabular">{num(v, 1)}</p><p className="truncate text-[10.5px] text-muted-foreground">{t(`payslip.${k}`)}</p></div>
            ))}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-semibold text-muted-foreground">{t('payslip.earnings')}</p>
            <div className="divide-y rounded-lg border px-3">
              {earnings.map((i) => { const [l, sub] = itemText(t, i); return <Row key={i.id} label={l} sub={sub}>{money(i.amount)}</Row> })}
              <Row label={<b>{t('payslip.gross')}</b>}>{money(p.gross_earnings)}</Row>
            </div>
          </div>
          {deductions.length > 0 && (
            <div>
              <p className="mb-1 text-[12px] font-semibold text-muted-foreground">{t('payslip.deductions')}</p>
              <div className="divide-y rounded-lg border px-3">
                {deductions.map((i) => { const [l] = itemText(t, i); return <Row key={i.id} label={l}><span className="text-destructive">−{money(i.amount)}</span></Row> })}
              </div>
            </div>
          )}
          <div className="rounded-xl bg-primary/10 p-4">
            <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{t('payslip.net')}</span><span className="text-xl font-semibold tabular text-primary">{money(p.net_payable)}</span></div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground"><span>{t('payslip.paid', { amount: money(p.paid_amount) })}</span><span>{t('payslip.outstanding', { amount: money(p.outstanding) })}</span></div>
          </div>
          {p.payments?.length > 0 && (
            <div>
              <p className="mb-1 text-[12px] font-semibold text-muted-foreground">{t('payslip.payments')}</p>
              <div className="divide-y rounded-lg border px-3">
                {p.payments.map((x) => (
                  <Row key={x.id} label={fmtDate(x.paid_on)} sub={`${t(`common:payment.${x.payment_method}`)}${x.reference ? ` · ${x.reference}` : ''}`}>{money(x.amount)}</Row>
                ))}
              </div>
            </div>
          )}
          <p className="text-[11.5px] text-muted-foreground">{p.overtime_minutes > 0 ? t('payslip.worked', { worked: minutesToHM(p.worked_minutes), ot: minutesToHM(p.overtime_minutes) }) : t('payslip.workedOnly', { worked: minutesToHM(p.worked_minutes) })}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={() => window.print()}><Printer />{t('common:actions.print')}</Button>
          <Button className="h-11 sm:h-9" onClick={onClose}>{t('common:actions.close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Settlement period label, e.g. "1 Dec – 7 Dec 2026" (wages are settled for any date range). */
const periodLabel = (p) => (p.period_start && p.period_end
  ? `${fmtDate(p.period_start, 'd MMM')} – ${fmtDate(p.period_end, 'd MMM yyyy')}`
  : fmtDate(`${p.month}-01`, 'MMMM yyyy'))

export default function Salary() {
  const { t } = useTranslation('employee')
  const [params, setParams] = useSearchParams()
  const [slip, setSlip] = useState(null)
  const pay = useApi('/me/payslips')
  const adv = useApi('/me/advances')
  const sal = pay.data?.salary

  return (
    <div className="space-y-4 animate-fade-in">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t('salary.title')}</h1>

      <Card className="p-4">
        <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><Wallet className="h-3.5 w-3.5" />{t('salary.structure')}</p>
        {pay.loading && !pay.data ? <Skeleton className="mt-2 h-7 w-40" /> : sal ? (
          <>
            <p className="mt-1 text-[24px] font-semibold tabular">
              {money(sal.wage_type === 'daily' ? sal.daily_rate : sal.monthly_salary)}
              <span className="text-sm font-normal text-muted-foreground"> / {sal.wage_type === 'daily' ? t('salary.perDay') : t('salary.perMonth')}</span>
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {[
                sal.overtime_rate_per_hour > 0 ? t('salary.otRate', { rate: money(sal.overtime_rate_per_hour) }) : null,
                sal.paid_leaves_per_month > 0 ? t('salary.paidLeave', { count: sal.paid_leaves_per_month }) : null,
                t('salary.since', { date: fmtDate(sal.effective_from) }),
              ].filter(Boolean).join(' · ')}
            </p>
          </>
        ) : <p className="mt-1 text-sm text-muted-foreground">{t('salary.notConfigured')}</p>}
      </Card>

      <Tabs value={params.get('tab') || 'payslips'} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList className="grid h-10 w-full grid-cols-2">
          <TabsTrigger value="payslips" className="justify-center py-1.5"><ReceiptText />{t('salary.payslips')}</TabsTrigger>
          <TabsTrigger value="advances" className="justify-center py-1.5"><HandCoins />{t('salary.advances')}</TabsTrigger>
        </TabsList>

        <TabsContent value="payslips">
          {pay.error && <ErrorState message={pay.error} onRetry={pay.refetch} />}
          {pay.loading && !pay.data ? <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
            : pay.data?.data?.length ? (
              <Card className="divide-y">
                {pay.data.data.map((p) => (
                  <button key={p.id} onClick={() => setSlip(p)} className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-accent/40 active:bg-accent/60">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold">{periodLabel(p)}</p>
                        <p className="mt-0.5 text-[12px] text-muted-foreground">{t('salary.payableDays', { days: num(p.payable_days, 1), gross: money(p.gross_earnings) })}</p>
                        {p.advance_deduction > 0 && <p className="mt-0.5 text-[12px] text-muted-foreground">{t('salary.advanceRecovered', { amount: money(p.advance_deduction) })}</p>}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p className="text-[15px] font-semibold tabular">{money(p.net_payable)}</p>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  </button>
                ))}
              </Card>
            ) : <Card><EmptyState icon={ReceiptText} title={t('salary.noPayslips')} description={t('salary.noPayslipsText')} /></Card>}
        </TabsContent>

        <TabsContent value="advances" className="space-y-3">
          <Card className="grid grid-cols-3 divide-x">
            {[['taken', adv.data?.totals.given], ['recovered', adv.data?.totals.recovered], ['balance', adv.data?.totals.outstanding]].map(([k, v]) => (
              <div key={k} className="min-w-0 px-2 py-3 text-center">
                <p className={cn('truncate text-[15px] font-semibold tabular', k === 'balance' && v > 0 && 'text-warning')}>{money(v || 0)}</p>
                <p className="truncate text-[11px] text-muted-foreground">{t(`salary.${k}`)}</p>
              </div>
            ))}
          </Card>
          {adv.loading && !adv.data ? <Skeleton className="h-24 rounded-xl" /> : adv.data?.data?.length ? (
            <Card className="divide-y">
              {adv.data.data.map((a) => (
                <div key={a.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold tabular">{money(a.amount)}</p>
                      <p className="text-[12px] text-muted-foreground">{fmtDate(a.given_on)} · {t(`common:payment.${a.payment_method}`)}{a.reference ? ` · ${a.reference}` : ''}</p>
                      {a.notes && <p className="mt-1 text-[12px] text-muted-foreground">{a.notes}</p>}
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                  {a.recoveries?.length > 0 && (
                    <div className="mt-2 space-y-0.5 border-t pt-2 text-[12px] text-muted-foreground">
                      {a.recoveries.map((r) => <p key={r.id}>{t('salary.recoveredIn', { amount: money(r.amount), month: r.payroll ? periodLabel(r.payroll) : t('salary.payroll') })}</p>)}
                    </div>
                  )}
                </div>
              ))}
            </Card>
          ) : <Card><EmptyState icon={HandCoins} title={t('salary.noAdvances')} description={t('salary.noAdvancesText')} /></Card>}
        </TabsContent>
      </Tabs>

      <Payslip p={slip} onClose={() => setSlip(null)} />
    </div>
  )
}
