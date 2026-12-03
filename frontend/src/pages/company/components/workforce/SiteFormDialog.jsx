import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import LocationPicker from '@/components/map/LocationPicker'
import { useMutation } from '@/hooks/useMutation'
import { SITE_STATUSES, useLookups } from './useLookups'

const blank = {
  name: '', code: '', project_id: '', address: '', latitude: '', longitude: '', geofence_radius_m: 200, client_name: '', client_phone: '',
  client_email: '', budget: '', contract_value: '', start_date: '', end_date: '', status: 'active', notes: '',
}

export default function SiteFormDialog({ open, onOpenChange, site, onSaved }) {
  const { t } = useTranslation('workforce')
  const isEdit = !!site
  const { projects } = useLookups()
  const [f, setF] = useState(blank)
  const autoAddress = useRef(false) // address was filled by the picker (safe to overwrite)
  const m = useMutation()
  const e = m.errors

  useEffect(() => {
    if (!open) return
    m.setErrors({})
    setF(site ? { ...blank, ...Object.fromEntries(Object.keys(blank).map((k) => [k, site[k] ?? ''])) } : blank)
    autoAddress.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, site])

  const set = (k) => (ev) => setF((p) => ({ ...p, [k]: ev.target.value }))

  // Location chosen via search / GPS / map: set coordinates, and fill the address
  // unless the admin typed their own.
  const onLocation = ({ latitude, longitude, address }) => {
    setF((p) => {
      const next = { ...p, latitude, longitude }
      if (address && (!p.address || autoAddress.current)) {
        next.address = address.length > 250 ? address.slice(0, 250) : address
        autoAddress.current = true
      }
      return next
    })
  }

  const submit = async () => {
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v]))
    const res = isEdit
      ? await m.run('put', `/company/sites/${site.id}`, body, { success: t('siteForm.updated') })
      : await m.run('post', '/company/sites', body, { success: t('siteForm.created') })
    onOpenChange(false)
    onSaved?.(res)
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} size="xl" loading={m.loading} onSubmit={submit}
      title={isEdit ? t('siteForm.editTitle') : t('sites.new')} description={t('siteForm.text')} submitLabel={isEdit ? t('common:actions.saveChanges') : t('siteForm.create')}>
      {e.plan && <div className="mb-4 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] font-medium text-warning">{e.plan}</div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('siteForm.name')} required error={e.name} className="sm:col-span-2"><Input value={f.name} onChange={set('name')} required /></Field>
            <Field label={t('siteForm.code')} error={e.code}><Input value={f.code} onChange={set('code')} placeholder="S-001" /></Field>
            <Field label={t('common:common.status')} required error={e.status}>
              <Select value={f.status} onChange={set('status')}>{SITE_STATUSES.map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}</Select>
            </Field>
            <Field label={t('siteForm.project')} error={e.project_id} className="sm:col-span-2">
              <Select value={f.project_id} onChange={set('project_id')} placeholder={t('siteForm.noProject')}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
            </Field>
            <Field label={t('common:common.address')} error={e.address} className="sm:col-span-2" hint={t('siteForm.addressHint')}>
              <Input value={f.address} onChange={(ev) => { autoAddress.current = false; set('address')(ev) }} />
            </Field>
          </div>
          <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('siteForm.clientCommercials')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('siteForm.clientName')} error={e.client_name}><Input value={f.client_name} onChange={set('client_name')} /></Field>
            <Field label={t('siteForm.clientPhone')} error={e.client_phone}><Input value={f.client_phone} onChange={set('client_phone')} /></Field>
            <Field label={t('siteForm.clientEmail')} error={e.client_email} className="sm:col-span-2"><Input type="email" value={f.client_email} onChange={set('client_email')} /></Field>
            <Field label={t('siteForm.contractValue')} error={e.contract_value}><Input type="number" min="0" step="0.01" value={f.contract_value} onChange={set('contract_value')} /></Field>
            <Field label={t('siteForm.budget')} error={e.budget}><Input type="number" min="0" step="0.01" value={f.budget} onChange={set('budget')} /></Field>
            <Field label={t('siteForm.startDate')} error={e.start_date}><Input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
            <Field label={t('siteForm.endDate')} error={e.end_date}><Input type="date" value={f.end_date} onChange={set('end_date')} /></Field>
            <Field label={t('common:common.notes')} error={e.notes} className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <p className="text-[13px] font-semibold">{t('siteForm.locationTitle')}</p>
            <p className="text-[12px] text-muted-foreground">{t('siteForm.locationText')}</p>
          </div>
          <LocationPicker latitude={f.latitude} longitude={f.longitude} radius={f.geofence_radius_m} onChange={onLocation} height={300} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('siteForm.latitude')} error={e.latitude}><Input type="number" step="any" value={f.latitude} onChange={set('latitude')} placeholder="18.5204" /></Field>
            <Field label={t('siteForm.longitude')} error={e.longitude}><Input type="number" step="any" value={f.longitude} onChange={set('longitude')} placeholder="73.8567" /></Field>
          </div>
          <Field label={t('siteForm.radius', { m: f.geofence_radius_m })} error={e.geofence_radius_m} hint={t('siteForm.radiusHint')}>
            <input type="range" min="20" max="2000" step="10" value={f.geofence_radius_m} onChange={set('geofence_radius_m')} className="w-full accent-[hsl(var(--primary))]" />
          </Field>
        </div>
      </div>
    </FormDialog>
  )
}
