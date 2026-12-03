import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Landmark, Pencil, Plus, Trash2 } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, money, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { DropdownMenuItem } from '@/components/ui/dropdown'
import { Field, Input, Select } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/misc'
import { PageHeader, StatCard } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { CLIENT_PAYMENT_TYPES, DateRange, MethodSelect, MobileRow, RowMenu, clientTypeLabel, methodLabel, pageMeta, useLookups, FilterBar } from './components/finance/shared'

const EMPTY = { site_id: '', amount: '', received_on: today(), payment_type: 'running_bill', payment_method: 'bank_transfer', reference: '', notes: '' }
const TYPE_TONE = { advance: 'violet', milestone: 'info', running_bill: 'primary', final: 'success', other: 'neutral' }

export default function ClientPayments() {
  const { t } = useTranslation('finance')
  const lookups = useLookups()
  const [params0] = useSearchParams() // e.g. /expenses?site_id=3 from a site's page
  const [filters, setFilters] = useState({ site_id: params0.get('site_id') || '', payment_type: '', from: '', to: '' })
  const [page, setPage] = useState(1)
  const params = { page, site_id: filters.site_id || undefined, payment_type: filters.payment_type || undefined, from: filters.from || undefined, to: filters.to || undefined }
  const { data, loading, error, refetch } = useApi('/company/client-payments', { params })
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const set = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1) }
  const site = useMemo(() => lookups.sites.find((s) => String(s.id) === String(filters.site_id)), [lookups, filters.site_id])

  const save = async () => {
    const body = { ...form, amount: Number(form.amount) }
    if (form.id) await m.run('put', `/company/client-payments/${form.id}`, body, { success: t('clientPayments.toast.updated') })
    else await m.run('post', '/company/client-payments', body, { success: t('clientPayments.toast.recorded') })
    setForm(null)
    refetch({ silent: true })
  }
  const remove = async () => {
    try { await m.run('delete', `/company/client-payments/${del.id}`, null, { success: t('clientPayments.toast.deleted') }) } finally { setDel(null) }
    refetch({ silent: true })
  }

  const columns = [
    { key: 'received_on', header: t('clientPayments.cols.received'), render: (p) => fmtDate(p.received_on) },
    { key: 'site', header: t('clientPayments.cols.site'), render: (p) => <div className="max-w-[240px]"><p className="truncate font-medium">{p.site?.name}</p><p className="truncate text-[11px] text-muted-foreground">{p.site?.client_name}</p></div> },
    { key: 'type', header: t('common:common.type'), render: (p) => <Badge tone={TYPE_TONE[p.payment_type]}>{clientTypeLabel(p.payment_type)}</Badge> },
    { key: 'method', header: t('common:common.method'), render: (p) => <div><p>{methodLabel(p.payment_method)}</p>{p.reference && <p className="font-mono text-[11px] text-muted-foreground">{p.reference}</p>}</div> },
    { key: 'notes', header: t('common:common.notes'), render: (p) => <span className="block max-w-[200px] truncate text-muted-foreground">{p.notes || '—'}</span> },
    { key: 'amount', header: t('common:common.amount'), align: 'right', render: (p) => <span className="font-semibold text-success">+{money(p.amount)}</span> },
    { key: 'actions', header: '', render: (p) => (
      <RowMenu>
        <DropdownMenuItem onSelect={() => setForm({ ...EMPTY, ...p, reference: p.reference || '', notes: p.notes || '' })}><Pencil />{t('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => setDel(p)}><Trash2 />{t('common:actions.delete')}</DropdownMenuItem>
      </RowMenu>
    ) },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title={t('clientPayments.title')} description={<span className="hidden sm:inline">{t('clientPayments.description')}</span>}
        actions={<Button className="w-full sm:w-auto" onClick={() => setForm({ ...EMPTY, site_id: filters.site_id })}><Plus />{t('clientPayments.record')}</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label={t('clientPayments.stats.total')} value={money(data?.total, { compact: true })} icon={Landmark} loading={loading && !data} hint={t('shared.currentFilters')} />
        <StatCard label={t('clientPayments.stats.count')} value={data?.list?.total ?? 0} icon={Landmark} loading={loading && !data} hint={site ? site.name : t('common:common.allSites')} />
        <StatCard label={t('clientPayments.stats.avg')} value={money(data?.list?.total ? data.total / data.list.total : 0, { compact: true })} icon={Landmark} loading={loading && !data} className="col-span-2 lg:col-span-1" />
      </div>

      <Card>
        <FilterBar>
          <Select value={filters.site_id} onChange={(e) => set('site_id', e.target.value)} placeholder={t('common:common.allSites')} className="sm:w-56">
            {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <Select value={filters.payment_type} onChange={(e) => set('payment_type', e.target.value)} placeholder={t('clientPayments.allTypes')} className="sm:w-44">
            {CLIENT_PAYMENT_TYPES.map((x) => <option key={x} value={x}>{clientTypeLabel(x)}</option>)}
          </Select>
          <DateRange from={filters.from} to={filters.to} onChange={(r) => { setFilters((f) => ({ ...f, ...r })); setPage(1) }} />
        </FilterBar>
        <DataTable columns={columns} rows={data?.list?.data} loading={loading} error={error} onRetry={refetch} pagination={pageMeta(data?.list)} onPage={setPage}
          renderMobile={(p) => (
            <MobileRow left={p.site?.name} leftSub={`${fmtDate(p.received_on)} · ${methodLabel(p.payment_method)}`}
              right={<span className="font-semibold text-success">+{money(p.amount)}</span>}
              rightSub={<Badge tone={TYPE_TONE[p.payment_type]}>{clientTypeLabel(p.payment_type)}</Badge>}
              trail={columns[columns.length - 1].render(p)} />
          )}
          empty={<EmptyState icon={Landmark} title={t('clientPayments.empty')} description={t('clientPayments.emptyText')}
            action={<Button size="sm" onClick={() => setForm({ ...EMPTY })}><Plus />{t('clientPayments.record')}</Button>} />} />
      </Card>

      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? t('clientPayments.edit') : t('clientPayments.recordTitle')} onSubmit={save} loading={m.loading} submitLabel={form?.id ? t('common:actions.saveChanges') : t('clientPayments.record')}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common:common.site')} required error={m.errors.site_id} className="sm:col-span-2">
              <Select value={form.site_id} onChange={(e) => setForm({ ...form, site_id: e.target.value })} placeholder={t('shared.selectSite')} required>
                {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.amount')} required error={m.errors.amount}><Input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
            <Field label={t('clientPayments.receivedOn')} required error={m.errors.received_on}><Input type="date" max={today()} value={form.received_on} onChange={(e) => setForm({ ...form, received_on: e.target.value })} required /></Field>
            <Field label={t('clientPayments.paymentType')} required error={m.errors.payment_type}>
              <Select value={form.payment_type} onChange={(e) => setForm({ ...form, payment_type: e.target.value })}>
                {CLIENT_PAYMENT_TYPES.map((x) => <option key={x} value={x}>{clientTypeLabel(x)}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.method')} required error={m.errors.payment_method}><MethodSelect value={form.payment_method} onChange={(v) => setForm({ ...form, payment_method: v })} /></Field>
            <Field label={t('shared.referenceUtr')} error={m.errors.reference}><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
            <Field label={t('common:common.notes')} error={m.errors.notes}><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </FormDialog>

      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={t('clientPayments.confirmDelete')} confirmLabel={t('common:actions.delete')} loading={m.loading} onConfirm={remove}
        description={del ? t('clientPayments.confirmDeleteText', { amount: money(del.amount), site: del.site?.name, date: fmtDate(del.received_on) }) : ''} />
    </div>
  )
}
