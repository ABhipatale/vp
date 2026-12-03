import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { money, today } from '@/lib/utils'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/misc'

const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC']
const CURRENCIES = ['INR', 'USD', 'AED', 'SGD', 'GBP', 'EUR']

/** Create (with plan + admin) or edit a company. */
export function CompanyDialog({ open, onOpenChange, company, onSaved }) {
  const { t } = useTranslation('platform')
  const editing = !!company
  const { data: plans } = useApi(open && !editing ? '/platform/plans' : null)
  const blank = { name: '', email: '', phone: '', address: '', gst_number: '', timezone: 'Asia/Kolkata', currency: 'INR', plan_id: '', subscription_status: 'trial', billing_cycle: 'monthly', admin_name: '', admin_email: '', admin_password: '' }
  const [f, setF] = useState(blank)
  const m = useMutation()

  useEffect(() => {
    if (!open) return
    m.setErrors({})
    setF(company ? { ...blank, ...Object.fromEntries(Object.entries(company).filter(([k]) => k in blank).map(([k, v]) => [k, v ?? ''])) } : blank)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, company])

  useEffect(() => {
    if (plans?.length && !f.plan_id && !editing) setF((x) => ({ ...x, plan_id: String(plans.find((p) => p.is_active)?.id || '') }))
  }, [plans]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async () => {
    const body = editing
      ? { name: f.name, email: f.email || null, phone: f.phone || null, address: f.address || null, gst_number: f.gst_number || null, timezone: f.timezone, currency: f.currency }
      : { ...f, email: f.email || null }
    const res = await m.run(editing ? 'put' : 'post', editing ? `/platform/companies/${company.id}` : '/platform/companies', body, { success: editing ? t('dialog.updated') : t('dialog.created') })
    onOpenChange(false)
    onSaved?.(res)
  }
  const e = m.errors

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="lg" title={editing ? t('dialog.editTitle') : t('dialog.newTitle')}
      description={editing ? t('dialog.editDesc') : t('dialog.newDesc')}
      onSubmit={submit} loading={m.loading} submitLabel={editing ? t('common:actions.saveChanges') : t('dialog.create')}>
      <div className="space-y-6">
        <section>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('dialog.company')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('dialog.name')} required error={e.name} className="sm:col-span-2"><Input value={f.name} onChange={set('name')} required /></Field>
            <Field label={t('common:common.email')} error={e.email}><Input type="email" value={f.email} onChange={set('email')} /></Field>
            <Field label={t('common:common.phone')} error={e.phone}><Input value={f.phone} onChange={set('phone')} /></Field>
            <Field label={t('common:common.address')} error={e.address} className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
            <Field label={t('dialog.gst')} error={e.gst_number}><Input value={f.gst_number} onChange={set('gst_number')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('dialog.timezone')} error={e.timezone}><Select value={f.timezone} onChange={set('timezone')}>{TIMEZONES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
              <Field label={t('dialog.currency')} error={e.currency}><Select value={f.currency} onChange={set('currency')}>{CURRENCIES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
            </div>
          </div>
        </section>
        {!editing && (
          <>
            <section>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('dialog.subscription')}</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t('dialog.plan')} required error={e.plan_id}>
                  <Select value={f.plan_id} onChange={set('plan_id')} required placeholder={t('dialog.selectPlan')}>
                    {plans?.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price_monthly, { decimals: 0 })}{t('dialog.perMo')}</option>)}
                  </Select>
                </Field>
                <Field label={t('common:common.status')} error={e.subscription_status}><Select value={f.subscription_status} onChange={set('subscription_status')}><option value="trial">{t('dialog.trial')}</option><option value="active">{t('dialog.activePaid')}</option></Select></Field>
                <Field label={t('dialog.billing')} error={e.billing_cycle}><Select value={f.billing_cycle} onChange={set('billing_cycle')}><option value="monthly">{t('dialog.monthly')}</option><option value="yearly">{t('dialog.yearly')}</option></Select></Field>
              </div>
            </section>
            <section>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('dialog.admin')}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('dialog.adminName')} required error={e.admin_name}><Input value={f.admin_name} onChange={set('admin_name')} required /></Field>
                <Field label={t('dialog.adminEmail')} required error={e.admin_email}><Input type="email" value={f.admin_email} onChange={set('admin_email')} required /></Field>
                <Field label={t('dialog.tempPassword')} required error={e.admin_password} hint={t('dialog.tempPasswordHint')} className="sm:col-span-2"><Input type="text" value={f.admin_password} onChange={set('admin_password')} required autoComplete="new-password" /></Field>
              </div>
            </section>
          </>
        )}
      </div>
    </FormDialog>
  )
}


/** Change company status with reason. */
export function StatusDialog({ company, status, onOpenChange, onDone }) {
  const { t } = useTranslation('platform')
  const [reason, setReason] = useState('')
  const m = useMutation()
  useEffect(() => { setReason('') }, [status])
  const copy = status ? { title: t(`dialog.status.${status}.title`), label: t(`dialog.status.${status}.label`), text: t(`dialog.status.${status}.text`), destructive: status !== 'active' } : {}
  return (
    <ConfirmDialog open={!!status} onOpenChange={(o) => !o && onOpenChange(null)} title={`${copy.title}: ${company?.name || ''}`} description={copy.text}
      confirmLabel={copy.label} destructive={copy.destructive} loading={m.loading}
      onConfirm={async () => {
        await m.run('post', `/platform/companies/${company.id}/status`, { status, reason: reason || null }, { success: t(`dialog.statusDone.${status}`) })
        onOpenChange(null)
        onDone?.()
      }}>
      <Field label={t('dialog.reason')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('dialog.reasonPh')} maxLength={255} /></Field>
    </ConfirmDialog>
  )
}

/** New subscription period: renew / upgrade / downgrade. */
export function SubscriptionDialog({ open, onOpenChange, companyId, current, onSaved }) {
  const { t } = useTranslation('platform')
  const { data: plans } = useApi(open ? '/platform/plans' : null)
  const [f, setF] = useState({})
  const m = useMutation()
  useEffect(() => {
    if (!open) return
    m.setErrors({})
    setF({ plan_id: String(current?.plan_id || ''), status: 'active', billing_cycle: current?.billing_cycle || 'monthly', amount: '', starts_at: today(), ends_at: '', mark_paid: true, payment_reference: '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const plan = plans?.find((p) => String(p.id) === String(f.plan_id))
  const defaultAmount = plan ? (f.billing_cycle === 'yearly' ? plan.price_yearly : plan.price_monthly) : 0
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (!f.starts_at) return
    const d = new Date(f.starts_at)
    if (f.billing_cycle === 'yearly') d.setFullYear(d.getFullYear() + 1)
    else d.setMonth(d.getMonth() + 1)
    setF((x) => ({ ...x, ends_at: d.toISOString().slice(0, 10) }))
  }, [f.starts_at, f.billing_cycle])

  const submit = async () => {
    const res = await m.run('post', '/platform/subscriptions', {
      company_id: companyId, plan_id: f.plan_id, status: f.status, billing_cycle: f.billing_cycle,
      amount: f.amount === '' ? null : f.amount, starts_at: f.starts_at, ends_at: f.ends_at || null,
      mark_paid: !!f.mark_paid, payment_reference: f.payment_reference || null,
    }, { success: t('dialog.subUpdated') })
    onOpenChange(false)
    onSaved?.(res)
  }
  const e = m.errors
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={t('dialog.subTitle')} description={t('dialog.subDesc')} onSubmit={submit} loading={m.loading} submitLabel={t('dialog.subSave')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('dialog.plan')} required error={e.plan_id} className="sm:col-span-2">
          <Select value={f.plan_id || ''} onChange={set('plan_id')} required placeholder={t('dialog.selectPlan')}>
            {plans?.map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price_monthly, { decimals: 0 })}{t('dialog.perMo')} · {money(p.price_yearly, { decimals: 0 })}{t('dialog.perYr')}{!p.is_active ? ` ${t('dialog.inactivePlan')}` : ''}</option>)}
          </Select>
        </Field>
        <Field label={t('common:common.status')} error={e.status}><Select value={f.status || 'active'} onChange={set('status')}>{['trial', 'active', 'past_due', 'cancelled'].map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select></Field>
        <Field label={t('dialog.billingCycle')} error={e.billing_cycle}><Select value={f.billing_cycle || 'monthly'} onChange={set('billing_cycle')}><option value="monthly">{t('dialog.monthly')}</option><option value="yearly">{t('dialog.yearly')}</option></Select></Field>
        <Field label={t('dialog.starts')} required error={e.starts_at}><Input type="date" value={f.starts_at || ''} onChange={set('starts_at')} required /></Field>
        <Field label={t('dialog.ends')} error={e.ends_at}><Input type="date" value={f.ends_at || ''} onChange={set('ends_at')} /></Field>
        <Field label={t('common:common.amount')} error={e.amount} hint={t('dialog.planPrice', { amount: money(defaultAmount, { decimals: 0 }) })}><Input type="number" min="0" step="0.01" value={f.amount ?? ''} onChange={set('amount')} placeholder={String(defaultAmount)} /></Field>
        <Field label={t('dialog.paymentRef')} error={e.payment_reference}><Input value={f.payment_reference || ''} onChange={set('payment_reference')} placeholder="INV-…" /></Field>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
          <span><span className="block text-sm font-medium">{t('dialog.markPaid')}</span><span className="text-xs text-muted-foreground">{t('dialog.markPaidHint')}</span></span>
          <Switch checked={!!f.mark_paid} onCheckedChange={(v) => setF({ ...f, mark_paid: v })} />
        </label>
      </div>
    </FormDialog>
  )
}
