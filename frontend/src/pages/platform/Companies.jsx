import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Archive, Building2, Eye, MoreHorizontal, Pause, Pencil, Play, Plus, Power } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, num } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown'
import { SearchInput } from '@/components/ui/input'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { PageHeader, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Segmented } from '@/components/ui/tabs'
import { CompanyDialog, StatusDialog } from './components/dialogs'

export function CompanyActions({ company, onEdit, onStatus, onArchive, onView }) {
  const { t } = useTranslation('platform')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={(e) => e.stopPropagation()} aria-label={t('common:common.actions')}><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
        {onView && <DropdownMenuItem onSelect={onView}><Eye />{t('companies.actions.view')}</DropdownMenuItem>}
        <DropdownMenuItem onSelect={onEdit}><Pencil />{t('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuSeparator />
        {company.status !== 'active' && <DropdownMenuItem onSelect={() => onStatus('active')}><Play />{t('companies.actions.activate')}</DropdownMenuItem>}
        {company.status !== 'suspended' && <DropdownMenuItem onSelect={() => onStatus('suspended')}><Pause />{t('companies.actions.suspend')}</DropdownMenuItem>}
        {company.status !== 'inactive' && <DropdownMenuItem onSelect={() => onStatus('inactive')}><Power />{t('companies.actions.deactivate')}</DropdownMenuItem>}
        {onArchive && (<><DropdownMenuSeparator /><DropdownMenuItem destructive onSelect={onArchive}><Archive />{t('companies.actions.archive')}</DropdownMenuItem></>)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function Companies() {
  const { t } = useTranslation('platform')
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const status = params.get('status') || ''
  const q = useDebounced(search)
  const { data, loading, error, refetch } = useApi('/platform/companies', { params: { search: q || undefined, status: status || undefined, page } })

  const [dialog, setDialog] = useState({ open: false, company: null })
  const [statusTarget, setStatusTarget] = useState({ company: null, status: null })
  const [archiveTarget, setArchiveTarget] = useState(null)
  const archive = useMutation()

  const columns = [
    {
      key: 'name', header: t('companies.company'), render: (c) => (
        <div className="flex items-center gap-3">
          <Avatar name={c.name} className="h-9 w-9 rounded-lg" />
          <div className="min-w-0"><p className="max-w-[240px] truncate font-medium">{c.name}</p><p className="max-w-[240px] truncate text-xs text-muted-foreground">{c.email || '—'}</p></div>
        </div>
      ),
    },
    { key: 'plan', header: t('companies.plan'), render: (c) => c.current_subscription ? (
      <div className="flex items-center gap-1.5"><Badge tone="primary">{c.current_subscription.plan?.name}</Badge><StatusBadge status={c.current_subscription.status} /></div>
    ) : <span className="text-muted-foreground">—</span> },
    { key: 'employees_count', header: t('companies.employees'), align: 'right', render: (c) => num(c.employees_count) },
    { key: 'sites_count', header: t('companies.sites'), align: 'right', render: (c) => num(c.sites_count) },
    { key: 'users_count', header: t('companies.users'), align: 'right', render: (c) => num(c.users_count) },
    { key: 'status', header: t('common:common.status'), render: (c) => <StatusBadge status={c.status} /> },
    { key: 'created_at', header: t('companies.joined'), render: (c) => <span className="text-muted-foreground">{fmtDate(c.created_at)}</span> },
    { key: 'actions', header: '', align: 'right', render: (c) => (
      <CompanyActions company={c} onView={() => nav(`/platform/companies/${c.id}`)} onEdit={() => setDialog({ open: true, company: c })}
        onStatus={(s) => setStatusTarget({ company: c, status: s })} onArchive={() => setArchiveTarget(c)} />
    ) },
  ]

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('companies.title')} description={t('companies.description')}
        actions={<Button onClick={() => setDialog({ open: true, company: null })}><Plus />{t('dashboard.newCompany')}</Button>} />
      <Card>
        <Toolbar>
          <SearchInput className="w-full sm:w-72" placeholder={t('companies.search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          <div className="hidden flex-1 sm:block" />
          <div className="-mx-1 overflow-x-auto px-1 scrollbar-thin">
          <Segmented value={status} onChange={(v) => { setPage(1); setParams(v ? { status: v } : {}) }}
            options={[{ value: '', label: t('common:common.all') }, ...['active', 'suspended', 'inactive'].map((v) => ({ value: v, label: t(`common:status.${v}`) }))]} />
          </div>
        </Toolbar>
        <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch}
          pagination={data} onPage={setPage} onRowClick={(c) => nav(`/platform/companies/${c.id}`)}
          renderMobile={(c) => (
            <div className="flex items-start gap-3">
              <Avatar name={c.name} className="h-9 w-9 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-medium">{c.name}</p>
                  <StatusBadge status={c.status} />
                </div>
                <p className="truncate text-xs text-muted-foreground">{c.email || '—'}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {c.current_subscription && <Badge tone="primary">{c.current_subscription.plan?.name}</Badge>}
                  <span>{t('companies.usage', { employees: num(c.employees_count), sites: num(c.sites_count), users: num(c.users_count) })}</span>
                </div>
              </div>
            </div>
          )}
          empty={<EmptyState icon={Building2} title={t('companies.empty')} description={search || status ? t('companies.emptyFiltered') : t('companies.emptyNew')}
            action={!search && !status && <Button size="sm" onClick={() => setDialog({ open: true, company: null })}><Plus />{t('dashboard.newCompany')}</Button>} />} />
      </Card>

      <CompanyDialog open={dialog.open} company={dialog.company} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        onSaved={(c) => (dialog.company ? refetch() : nav(`/platform/companies/${c.id}`))} />
      <StatusDialog company={statusTarget.company} status={statusTarget.status} onOpenChange={() => setStatusTarget({ company: null, status: null })} onDone={() => refetch({ silent: true })} />
      <ConfirmDialog open={!!archiveTarget} onOpenChange={(o) => !o && setArchiveTarget(null)} destructive loading={archive.loading}
        title={t('companies.archiveTitle', { name: archiveTarget?.name })} description={t('companies.archiveText')}
        confirmLabel={t('companies.archive')} onConfirm={async () => {
          await archive.run('delete', `/platform/companies/${archiveTarget.id}`, null, { success: t('companies.archived') })
          setArchiveTarget(null)
          refetch({ silent: true })
        }} />
    </div>
  )
}
