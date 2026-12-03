import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, money, today } from '@/lib/utils'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { MethodSelect } from './shared'

/** Finalize + pay the full outstanding of one settlement (POST /payroll/{id}/settle). */
export default function SettleDialog({ row, from, to, onOpenChange, onDone }) {
  const { t } = useTranslation('finance')
  const [f, setF] = useState({ paid_on: today(), payment_method: 'cash', reference: '' })
  const m = useMutation()
  useEffect(() => { if (row) setF({ paid_on: today(), payment_method: 'cash', reference: '' }) }, [row])
  const amount = row?.payroll ? (row.payroll.status === 'draft' ? row.payroll.net_payable : row.payroll.outstanding) : 0

  const submit = async () => {
    await m.run('post', `/company/payroll/${row.payroll.id}/settle`, { ...f, reference: f.reference || undefined },
      { success: t('wages.toast.settled', { name: row.employee.name, amount: money(amount) }) })
    onOpenChange(false)
    onDone?.()
  }

  return (
    <FormDialog open={!!row} onOpenChange={onOpenChange} size="sm" loading={m.loading} onSubmit={submit}
      title={row ? t('wages.settle.title', { name: row.employee.name }) : ''}
      description={row ? t('wages.settle.desc', { from: fmtDate(from, 'd MMM'), to: fmtDate(to, 'd MMM yyyy') }) : ''}
      submitLabel={t('wages.settle.confirm', { amount: money(amount) })}>
      {row && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-muted/30 p-4">
            <p className="text-[12px] text-muted-foreground">{t('wages.settle.amount')}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{money(amount)}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {t('wages.cols.earned')} {money(row.payroll.gross_earnings)}
              {row.payroll.advance_deduction > 0 && ` · ${t('wages.cols.advance')} −${money(row.payroll.advance_deduction)}`}
              {row.payroll.paid_amount > 0 && ` · ${t('wages.kpi.paid')} ${money(row.payroll.paid_amount)}`}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('wages.settle.paidOn')} required error={m.errors.paid_on}>
              <Input type="date" max={today()} value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} required />
            </Field>
            <Field label={t('common:common.method')} required error={m.errors.payment_method}>
              <MethodSelect value={f.payment_method} onChange={(v) => setF({ ...f, payment_method: v })} />
            </Field>
          </div>
          <Field label={t('wages.settle.reference')} error={m.errors.reference}>
            <Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder={t('common:common.optional')} />
          </Field>
        </div>
      )}
    </FormDialog>
  )
}
