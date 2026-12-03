import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Package, Pencil, Plus, Trash2, Users, MapPinned, X } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, money, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { EmptyState, ErrorState, Skeleton, Switch } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'

function PlanDialog({ open, onOpenChange, plan, onSaved }) {
  const { t } = useTranslation('platform')
  const [f, setF] = useState({})
  const [feature, setFeature] = useState('')
  const m = useMutation()
  useEffect(() => {
    if (!open) return
    m.setErrors({})
    setFeature('')
    setF(plan
      ? { name: plan.name, price_monthly: plan.price_monthly, price_yearly: plan.price_yearly, max_employees: plan.max_employees ?? '', max_sites: plan.max_sites ?? '', features: plan.features || [], is_active: plan.is_active }
      : { name: '', price_monthly: '', price_yearly: '', max_employees: '', max_sites: '', features: [], is_active: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const addFeature = () => {
    const v = feature.trim()
    if (v && !f.features.includes(v)) setF({ ...f, features: [...f.features, v] })
    setFeature('')
  }
  const submit = async () => {
    const body = { ...f, max_employees: f.max_employees === '' ? null : Number(f.max_employees), max_sites: f.max_sites === '' ? null : Number(f.max_sites) }
    await m.run(plan ? 'put' : 'post', plan ? `/platform/plans/${plan.id}` : '/platform/plans', body, { success: plan ? t('plans.updated') : t('plans.created') })
    onOpenChange(false)
    onSaved()
  }
  const e = m.errors
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={plan ? t('plans.editTitle', { name: plan.name }) : t('plans.new')} description={t('plans.dialogDesc')} onSubmit={submit} loading={m.loading}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('plans.name')} required error={e.name} className="sm:col-span-2"><Input value={f.name || ''} onChange={set('name')} required /></Field>
        <Field label={t('plans.monthly')} required error={e.price_monthly}><Input type="number" min="0" step="0.01" value={f.price_monthly ?? ''} onChange={set('price_monthly')} required /></Field>
        <Field label={t('plans.yearly')} required error={e.price_yearly}><Input type="number" min="0" step="0.01" value={f.price_yearly ?? ''} onChange={set('price_yearly')} required /></Field>
        <Field label={t('plans.maxEmployees')} error={e.max_employees} hint={t('plans.unlimitedHint')}><Input type="number" min="1" value={f.max_employees ?? ''} onChange={set('max_employees')} /></Field>
        <Field label={t('plans.maxSites')} error={e.max_sites} hint={t('plans.unlimitedHint')}><Input type="number" min="1" value={f.max_sites ?? ''} onChange={set('max_sites')} /></Field>
        <Field label={t('plans.features')} error={e.features || e['features.0']} className="sm:col-span-2">
          <div className="flex gap-2">
            <Input value={feature} onChange={(ev) => setFeature(ev.target.value)} placeholder={t('plans.featurePh')}
              onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); addFeature() } }} />
            <Button type="button" variant="outline" onClick={addFeature}><Plus />{t('common:actions.add')}</Button>
          </div>
          {f.features?.length > 0 && (
            <ul className="mt-2 space-y-1">
              {f.features.map((x, i) => (
                <li key={x} className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-sm">
                  <Check className="h-3.5 w-3.5 text-success" /><span className="min-w-0 flex-1 break-words">{x}</span>
                  <button type="button" onClick={() => setF({ ...f, features: f.features.filter((_, j) => j !== i) })} className="rounded p-0.5 text-muted-foreground hover:text-destructive" aria-label={t('common:actions.remove')}><X className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
          <span><span className="block text-sm font-medium">{t('plans.available')}</span><span className="text-xs text-muted-foreground">{t('plans.availableHint')}</span></span>
          <Switch checked={!!f.is_active} onCheckedChange={(v) => setF({ ...f, is_active: v })} />
        </label>
      </div>
    </FormDialog>
  )
}

export default function Plans() {
  const { t } = useTranslation('platform')
  const { data, loading, error, refetch } = useApi('/platform/plans')
  const [dialog, setDialog] = useState({ open: false, plan: null })
  const [del, setDel] = useState(null)
  const m = useMutation()

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />
  const popular = data?.reduce((best, p) => (!best || p.subscriptions_count > best.subscriptions_count ? p : best), null)

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('plans.title')} description={t('plans.description')}
        actions={<Button onClick={() => setDialog({ open: true, plan: null })}><Plus />{t('plans.new')}</Button>} />
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-80" />)}</div>
      ) : data?.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <Card key={p.id} className={cn('relative flex flex-col p-5 transition hover:shadow-elevated sm:p-6', p.id === popular?.id && p.subscriptions_count > 0 && 'border-primary/50 ring-1 ring-primary/20', !p.is_active && 'opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold">{p.name}</h3>
                    {!p.is_active && <Badge>{t('plans.inactive')}</Badge>}
                    {p.id === popular?.id && p.subscriptions_count > 0 && <Badge tone="primary">{t('plans.popular')}</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t('plans.activeSubs', { count: p.subscriptions_count })}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ open: true, plan: p })} aria-label={t('common:actions.edit')}><Pencil /></Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setDel(p)} aria-label={t('common:actions.delete')}><Trash2 /></Button>
                </div>
              </div>
              <div className="mt-5">
                <span className="text-3xl font-semibold tracking-tight tabular">{money(p.price_monthly, { decimals: 0 })}</span><span className="text-sm text-muted-foreground"> {t('plans.perMonth')}</span>
                <p className="mt-1 text-xs text-muted-foreground">{t('plans.billedYearly', { amount: money(p.price_yearly, { decimals: 0 }) })}</p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-muted/60 p-2.5"><Users className="mb-1 h-4 w-4 text-muted-foreground" /><p className="text-sm font-semibold">{p.max_employees ? num(p.max_employees) : t('plans.unlimited')}</p><p className="text-[11px] text-muted-foreground">{t('plans.employees')}</p></div>
                <div className="rounded-lg bg-muted/60 p-2.5"><MapPinned className="mb-1 h-4 w-4 text-muted-foreground" /><p className="text-sm font-semibold">{p.max_sites ? num(p.max_sites) : t('plans.unlimited')}</p><p className="text-[11px] text-muted-foreground">{t('plans.sites')}</p></div>
              </div>
              <ul className="mt-5 flex-1 space-y-2">
                {(p.features || []).map((f) => <li key={f} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>)}
              </ul>
            </Card>
          ))}
        </div>
      ) : <Card><EmptyState icon={Package} title={t('plans.empty')} description={t('plans.emptyText')} action={<Button size="sm" onClick={() => setDialog({ open: true, plan: null })}><Plus />{t('plans.new')}</Button>} /></Card>}

      <PlanDialog open={dialog.open} plan={dialog.plan} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} onSaved={() => refetch({ silent: true })} />
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive loading={m.loading} confirmLabel={t('common:actions.delete')}
        title={t('plans.deleteTitle', { name: del?.name })} description={t('plans.deleteText')}
        onConfirm={async () => {
          await m.run('delete', `/platform/plans/${del.id}`, null, { success: (r) => r.message })
          setDel(null)
          refetch({ silent: true })
        }} />
    </div>
  )
}
