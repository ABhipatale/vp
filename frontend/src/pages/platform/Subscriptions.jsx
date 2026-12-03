import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, CreditCard, MoreHorizontal, Plus } from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, money } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown'
import { FormDialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/misc'
import { PageHeader, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { SubscriptionDialog } from './components/dialogs'

const STATUSES = ['trial', 'active', 'past_due', 'cancelled', 'expired']

export default function Subscriptions() {
  const { t } = useTranslation('platform')
  const [filters, setFilters] = useState({ status: '', company_id: '' })
  const [page, setPage] = useState(1)
  const { data, loading, error, refetch } = useApi('/platform/subscriptions', { params: { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), page } })
  const { data: companies } = useApi('/platform/companies', { params: { per_page: 100, sort: 'name', dir: 'asc' } })
  const m = useMutation()
  const [pick, setPick] = useState({ open: false, companyId: '' })
  const [newSub, setNewSub] = useState(null)

  const update = async (s, body, msg) => {
    await m.run('put', `/platform/subscriptions/${s.id}`, body, { success: msg })
    refetch({ silent: true })
  }
  const setF = (k) => (e) => { setPage(1); setFilters({ ...filters, [k]: e.target.value }) }

  const columns = [
    { key: 'company', header: t('subscriptions.company'), render: (s) => (
      <Link to={`/platform/companies/${s.company_id}`} className="font-medium hover:text-primary" onClick={(e) => e.stopPropagation()}>{s.company?.name}</Link>
    ) },
    { key: 'plan', header: t('subscriptions.plan'), render: (s) => <Badge tone="primary">{s.plan?.name}</Badge> },
    { key: 'cycle', header: t('subscriptions.billing'), render: (s) => <span className="text-muted-foreground">{t(`subscriptions.${s.billing_cycle}`)}</span> },
    { key: 'amount', header: t('subscriptions.amount'), align: 'right', render: (s) => <span className="font-medium">{money(s.amount, { decimals: 0 })}</span> },
    { key: 'period', header: t('subscriptions.period'), render: (s) => <span className="text-muted-foreground">{fmtDate(s.starts_at)} – {s.ends_at ? fmtDate(s.ends_at) : t('subscriptions.open')}</span> },
    { key: 'paid', header: t('subscriptions.payment'), render: (s) => s.paid_at
      ? <div><span className="inline-flex items-center gap-1 text-success"><BadgeCheck className="h-3.5 w-3.5" />{fmtDate(s.paid_at)}</span>{s.payment_reference && <p className="font-mono text-[11px] text-muted-foreground">{s.payment_reference}</p>}</div>
      : <Badge tone="warning">{t('subscriptions.unpaid')}</Badge> },
    { key: 'status', header: t('common:common.status'), render: (s) => <StatusBadge status={s.status} /> },
    { key: 'a', header: '', align: 'right', render: (s) => rowMenu(s) },
  ]

  function rowMenu(s) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('common:common.actions')} onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button></DropdownMenuTrigger>
        <DropdownMenuContent>
          {!s.paid_at && <DropdownMenuItem onSelect={() => update(s, { mark_paid: true }, t('subscriptions.markedPaid'))}><BadgeCheck />{t('subscriptions.markPaid')}</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setNewSub({ companyId: s.company_id, current: s })}><Plus />{t('subscriptions.renew')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t('subscriptions.setStatus')}</DropdownMenuLabel>
          {STATUSES.filter((x) => x !== s.status).map((x) => (
            <DropdownMenuItem key={x} onSelect={() => update(s, { status: x }, t('subscriptions.statusUpdated'))}><StatusBadge status={x} /></DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('subscriptions.title')} description={t('subscriptions.description')}
        actions={<Button onClick={() => setPick({ open: true, companyId: '' })}><Plus />{t('subscriptions.new')}</Button>} />
      <Card>
        <Toolbar>
          <div className="grid w-full gap-2 sm:flex sm:w-auto sm:items-center">
            <Select value={filters.company_id} onChange={setF('company_id')} placeholder={t('subscriptions.allCompanies')} className="sm:w-64">
              {companies?.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={filters.status} onChange={setF('status')} placeholder={t('common:common.allStatuses')} className="sm:w-44">
              {STATUSES.map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}
            </Select>
          </div>
        </Toolbar>
        <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage}
          renderMobile={(s) => (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/platform/companies/${s.company_id}`} className="min-w-0 truncate font-medium">{s.company?.name}</Link>
                <div className="flex shrink-0 items-center gap-1"><StatusBadge status={s.status} />{rowMenu(s)}</div>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <Badge tone="primary">{s.plan?.name}</Badge>
                <span>{t(`subscriptions.${s.billing_cycle}`)}</span>
                <span className="font-medium text-foreground tabular">{money(s.amount, { decimals: 0 })}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{fmtDate(s.starts_at)} – {s.ends_at ? fmtDate(s.ends_at) : t('subscriptions.open')}</span>
                {s.paid_at ? <span className="inline-flex items-center gap-1 text-success"><BadgeCheck className="h-3.5 w-3.5" />{fmtDate(s.paid_at)}</span> : <Badge tone="warning">{t('subscriptions.unpaid')}</Badge>}
              </div>
            </div>
          )}
          empty={<EmptyState icon={CreditCard} title={t('subscriptions.empty')} description={t('common:table.tryFilters')} />} />
      </Card>

      <FormDialog open={pick.open} onOpenChange={(o) => setPick({ ...pick, open: o })} title={t('subscriptions.pickTitle')} description={t('subscriptions.pickDesc')} submitLabel={t('subscriptions.continue')}
        onSubmit={() => { setNewSub({ companyId: Number(pick.companyId), current: null }); setPick({ open: false, companyId: '' }) }}>
        <Field label={t('subscriptions.company')} required>
          <Select value={pick.companyId} onChange={(e) => setPick({ ...pick, companyId: e.target.value })} required placeholder={t('subscriptions.selectCompany')}>
            {companies?.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      </FormDialog>
      <SubscriptionDialog open={!!newSub} onOpenChange={(o) => !o && setNewSub(null)} companyId={newSub?.companyId} current={newSub?.current} onSaved={() => refetch({ silent: true })} />
    </div>
  )
}
