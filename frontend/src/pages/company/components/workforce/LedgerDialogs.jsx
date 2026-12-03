import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { useMutation } from '@/hooks/useMutation'
import { today } from '@/lib/utils'

const METHODS = ['bank_transfer', 'cash', 'upi', 'cheque', 'other']

export function ExpenseDialog({ open, onOpenChange, siteId, onSaved }) {
  const { t } = useTranslation('workforce')
  const blank = { category: 'material', amount: '', expense_date: today(), vendor: '', description: '', reference: '' }
  const [f, setF] = useState(blank)
  const [file, setFile] = useState(null)
  const m = useMutation()
  useEffect(() => { if (open) { setF(blank); setFile(null); m.setErrors({}) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  const submit = async () => {
    const fd = new FormData()
    fd.append('site_id', siteId)
    Object.entries(f).forEach(([k, v]) => v !== '' && fd.append(k, v))
    if (file) fd.append('receipt', file)
    await m.run('post', '/company/expenses', fd, { success: t('ledger.expenseRecorded') })
    onOpenChange(false)
    onSaved?.()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('ledger.addExpenseTitle')} loading={m.loading} onSubmit={submit} submitLabel={t('ledger.addExpense')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('common:common.category')} required error={m.errors.category}>
          <Select value={f.category} onChange={set('category')}>{['material', 'transportation', 'equipment', 'subcontractor', 'other'].map((c) => <option key={c} value={c}>{t(`common:expenseCategory.${c}`)}</option>)}</Select>
        </Field>
        <Field label={t('common:common.amount')} required error={m.errors.amount}><Input type="number" min="0.01" step="0.01" value={f.amount} onChange={set('amount')} required /></Field>
        <Field label={t('common:common.date')} required error={m.errors.expense_date}><Input type="date" max={today()} value={f.expense_date} onChange={set('expense_date')} required /></Field>
        <Field label={t('ledger.vendor')} error={m.errors.vendor}><Input value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label={t('common:common.description')} error={m.errors.description} className="sm:col-span-2"><Input value={f.description} onChange={set('description')} /></Field>
        <Field label={t('ledger.billRef')} error={m.errors.reference}><Input value={f.reference} onChange={set('reference')} /></Field>
        <Field label={t('ledger.receipt')} error={m.errors.receipt} hint={t('ledger.receiptHint')}><Input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
      </div>
    </FormDialog>
  )
}

export function ClientPaymentDialog({ open, onOpenChange, siteId, onSaved }) {
  const { t } = useTranslation('workforce')
  const blank = { amount: '', received_on: today(), payment_type: 'running_bill', payment_method: 'bank_transfer', reference: '', notes: '' }
  const [f, setF] = useState(blank)
  const m = useMutation()
  useEffect(() => { if (open) { setF(blank); m.setErrors({}) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  const submit = async () => {
    await m.run('post', '/company/client-payments', { ...f, site_id: siteId }, { success: t('ledger.paymentRecorded') })
    onOpenChange(false)
    onSaved?.()
  }
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('ledger.recordPaymentTitle')} loading={m.loading} onSubmit={submit} submitLabel={t('ledger.recordPayment')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('common:common.amount')} required error={m.errors.amount}><Input type="number" min="0.01" step="0.01" value={f.amount} onChange={set('amount')} required /></Field>
        <Field label={t('ledger.receivedOn')} required error={m.errors.received_on}><Input type="date" max={today()} value={f.received_on} onChange={set('received_on')} required /></Field>
        <Field label={t('common:common.type')} required>
          <Select value={f.payment_type} onChange={set('payment_type')}>{['advance', 'milestone', 'running_bill', 'final', 'other'].map((c) => <option key={c} value={c}>{t(`ledger.paymentType.${c}`)}</option>)}</Select>
        </Field>
        <Field label={t('common:common.method')} required>
          <Select value={f.payment_method} onChange={set('payment_method')}>{METHODS.map((c) => <option key={c} value={c}>{t(`common:payment.${c}`)}</option>)}</Select>
        </Field>
        <Field label={t('common:common.reference')} error={m.errors.reference}><Input value={f.reference} onChange={set('reference')} placeholder={t('ledger.refPh')} /></Field>
        <Field label={t('common:common.notes')} error={m.errors.notes}><Input value={f.notes} onChange={set('notes')} /></Field>
      </div>
    </FormDialog>
  )
}
