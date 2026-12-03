import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation } from '@/hooks/useMutation'
import { today } from '@/lib/utils'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/input'

export default function CorrectionDialog({ open, onOpenChange, initial, onDone }) {
  const { t } = useTranslation('employee')
  const blank = { date: today(-1), punch_in_time: '', punch_out_time: '', reason: '' }
  const [form, setForm] = useState(blank)
  const m = useMutation()
  useEffect(() => { if (open) setForm({ ...blank, ...(initial || {}) }) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    await m.run('post', '/me/corrections', {
      date: form.date, reason: form.reason,
      punch_in_time: form.punch_in_time || undefined, punch_out_time: form.punch_out_time || undefined,
    }, { success: t('correction.sent') })
    onOpenChange(false)
    onDone?.()
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('correction.title')} description={t('correction.description')} onSubmit={submit} loading={m.loading} submitLabel={t('correction.send')} size="sm">
      <div className="space-y-4">
        <Field label={t('correction.date')} required error={m.errors.date}><Input type="date" className="h-10" max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('correction.in')} error={m.errors.punch_in_time}><Input type="time" className="h-10" value={form.punch_in_time} onChange={(e) => setForm({ ...form, punch_in_time: e.target.value })} /></Field>
          <Field label={t('correction.out')} error={m.errors.punch_out_time}><Input type="time" className="h-10" value={form.punch_out_time} onChange={(e) => setForm({ ...form, punch_out_time: e.target.value })} /></Field>
        </div>
        <Field label={t('correction.reason')} required error={m.errors.reason}><Textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder={t('correction.reasonPh')} required /></Field>
      </div>
    </FormDialog>
  )
}
