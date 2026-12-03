import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Globe, ImagePlus, LifeBuoy, Save, Sparkles, Trash2 } from 'lucide-react'
import { useBranding } from '@/context/BrandingContext'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { ErrorState, Skeleton, Switch } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'

/** Application logo upload (shown on login page and sidebars). */
function LogoUploader() {
  const { t } = useTranslation('platform')
  const { branding, setBranding } = useBranding()
  const input = useRef(null)
  const up = useMutation()
  const del = useMutation()
  const [preview, setPreview] = useState(null)

  const pick = async (file) => {
    if (!file) return
    setPreview(URL.createObjectURL(file))
    const fd = new FormData()
    fd.append('logo', file)
    try {
      const res = await up.run('post', '/platform/settings/logo', fd, { success: t('settings.logoSaved') })
      setBranding(res)
    } finally {
      setPreview(null)
      if (input.current) input.current.value = ''
    }
  }
  const remove = async () => {
    const res = await del.run('delete', '/platform/settings/logo', null, { success: t('settings.logoRemoved') })
    setBranding(res)
  }
  const src = preview || branding.logo_url

  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium">{t('settings.appLogo')}</p>
      <div className="flex flex-col gap-4 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white">
          {src ? <img src={src} alt="" className="h-full w-full object-contain p-1.5" /> : <img src="/favicon.svg" alt="" className="h-10 w-10" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted-foreground">{t('settings.appLogoHint')}</p>
          {up.errors.logo && <p className="mt-1 text-xs font-medium text-destructive">{up.errors.logo}</p>}
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" loading={up.loading} onClick={() => input.current?.click()}><ImagePlus />{branding.logo_url ? t('settings.changeLogo') : t('settings.uploadLogo')}</Button>
            {branding.logo_url && <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" loading={del.loading} onClick={remove}><Trash2 />{t('common:actions.remove')}</Button>}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
      </div>
    </div>
  )
}

export default function PlatformSettings() {
  const { t } = useTranslation('platform')
  const { data, loading, error, refetch } = useApi('/platform/settings')
  const { data: plans } = useApi('/platform/plans')
  const { setBranding } = useBranding()
  const [f, setF] = useState(null)
  const m = useMutation()
  useEffect(() => { if (data) setF({ ...data, maintenance_message: data.maintenance_message || '' }) }, [data])

  if (error && !data) return <ErrorState message={error} onRetry={refetch} />
  if (!f || loading) return <div className="space-y-4"><Skeleton className="h-12 w-64" /><Skeleton className="h-64" /><Skeleton className="h-48" /></div>

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    const res = await m.run('put', '/platform/settings', { ...f, trial_days: Number(f.trial_days), maintenance_message: f.maintenance_message || null }, { success: t('settings.saved') })
    setF({ ...res, maintenance_message: res.maintenance_message || '' })
    setBranding({ platform_name: res.platform_name, logo_url: res.logo_url })
  }
  const er = m.errors

  return (
    <form onSubmit={save} className="animate-fade-in">
      <PageHeader title={t('settings.title')} description={t('settings.description')}
        actions={<Button type="submit" className="max-sm:hidden" loading={m.loading}><Save />{t('common:actions.saveChanges')}</Button>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><Globe className="h-4 w-4 text-primary" />{t('settings.branding')}</span>} description={t('settings.brandingDesc')}>
          <div className="space-y-4">
            <LogoUploader />
            <Field label={t('settings.platformName')} required error={er.platform_name}><Input value={f.platform_name} onChange={set('platform_name')} required /></Field>
            <Field label={t('settings.supportEmail')} required error={er.support_email} hint={t('settings.supportHint')}><Input type="email" value={f.support_email} onChange={set('support_email')} required /></Field>
          </div>
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" />{t('settings.onboarding')}</span>} description={t('settings.onboardingDesc')}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('settings.trialDays')} required error={er.trial_days}><Input type="number" min="0" max="90" value={f.trial_days} onChange={set('trial_days')} required /></Field>
              <Field label={t('settings.defaultPlan')} error={er.default_plan}>
                <Select value={f.default_plan || ''} onChange={set('default_plan')} placeholder={t('common:common.none')}>
                  {plans?.map((p) => <option key={p.id} value={p.slug}>{p.name}</option>)}
                </Select>
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span><span className="block text-sm font-medium">{t('settings.selfReg')}</span><span className="text-xs text-muted-foreground">{t('settings.selfRegHint')}</span></span>
              <Switch checked={!!f.allow_registrations} onCheckedChange={(v) => setF({ ...f, allow_registrations: v })} />
            </label>
          </div>
        </Panel>
        <Panel className="lg:col-span-2" title={<span className="flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-primary" />{t('settings.announcements')}</span>} description={t('settings.announcementsDesc')}>
          <Field label={t('settings.maintenance')} error={er.maintenance_message} hint={t('settings.maintenanceHint')}>
            <Textarea value={f.maintenance_message} onChange={set('maintenance_message')} maxLength={255} placeholder={t('settings.maintenancePh')} />
          </Field>
        </Panel>
      </div>
          <div className="sticky bottom-[76px] z-10 mt-5 sm:hidden">
        <Button type="submit" size="lg" className="w-full shadow-elevated" loading={m.loading}><Save />{t('common:actions.saveChanges')}</Button>
      </div>
    </form>
  )
}
