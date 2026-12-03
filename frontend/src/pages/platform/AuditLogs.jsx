import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollText } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { fmtDateTime, titleCase } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SearchInput } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/misc'
import { PageHeader, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'

const PREFIXES = ['auth', 'company', 'subscription', 'plan', 'system', 'employee', 'site', 'attendance', 'payroll', 'advance', 'expense', 'client_payment', 'leave']
const tone = (a) => (a.includes('deleted') || a.includes('rejected') || a.includes('status') ? 'danger' : a.includes('created') || a.includes('approved') ? 'success' : a.startsWith('auth') ? 'info' : 'primary')

function JsonBlock({ title, value }) {
  if (!value) return null
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11.5px] leading-relaxed scrollbar-thin">{JSON.stringify(value, null, 2)}</pre>
    </div>
  )
}

export default function AuditLogs() {
  const { t } = useTranslation('platform')
  const [filters, setFilters] = useState({ company_id: '', action: '' })
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)
  const action = useDebounced(filters.action)
  const { data, loading, error, refetch } = useApi('/platform/audit-logs', { params: { company_id: filters.company_id || undefined, action: action || undefined, page, per_page: 25 } })
  const { data: companies } = useApi('/platform/companies', { params: { per_page: 100, sort: 'name', dir: 'asc' } })

  const columns = [
    { key: 'created_at', header: t('audit.when'), render: (l) => <span className="text-muted-foreground tabular">{fmtDateTime(l.created_at)}</span> },
    { key: 'action', header: t('audit.action'), render: (l) => <Badge tone={tone(l.action)}>{l.action}</Badge> },
    { key: 'user', header: t('audit.user'), render: (l) => l.user ? <div><p className="font-medium">{l.user.name}</p><p className="text-xs text-muted-foreground">{l.user.email}</p></div> : <span className="text-muted-foreground">{t('audit.system')}</span> },
    { key: 'company', header: t('audit.company'), render: (l) => l.company?.name || <span className="text-muted-foreground">{t('audit.platform')}</span> },
    { key: 'subject', header: t('audit.record'), render: (l) => l.auditable_type ? <span className="font-mono text-xs">{l.auditable_type}#{l.auditable_id}</span> : '—' },
    { key: 'ip', header: t('audit.ip'), render: (l) => <span className="font-mono text-xs text-muted-foreground">{l.ip_address || '—'}</span> },
  ]

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('audit.title')} description={t('audit.description')} />
      <Card>
        <Toolbar>
          <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <SearchInput className="sm:w-64" placeholder={t('audit.searchPh')} value={filters.action} onChange={(e) => { setPage(1); setFilters({ ...filters, action: e.target.value }) }} />
            <Select value={PREFIXES.includes(filters.action) ? filters.action : ''} onChange={(e) => { setPage(1); setFilters({ ...filters, action: e.target.value }) }} placeholder={t('audit.anyModule')} className="sm:w-44">
              {PREFIXES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
            </Select>
            <Select value={filters.company_id} onChange={(e) => { setPage(1); setFilters({ ...filters, company_id: e.target.value }) }} placeholder={t('audit.allCompanies')} className="sm:w-60">
              {companies?.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        </Toolbar>
        <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} pagination={data} onPage={setPage} onRowClick={setSelected}
          renderMobile={(l) => (
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-2">
                <Badge tone={tone(l.action)} className="max-w-[60%] truncate">{l.action}</Badge>
                <span className="shrink-0 text-[11.5px] text-muted-foreground tabular">{fmtDateTime(l.created_at)}</span>
              </div>
              <p className="truncate text-[13px]"><span className="font-medium">{l.user?.name || t('audit.system')}</span><span className="text-muted-foreground"> · {l.company?.name || t('audit.platform')}</span></p>
              {l.auditable_type && <p className="font-mono text-[11px] text-muted-foreground">{l.auditable_type}#{l.auditable_id}</p>}
            </div>
          )}
          empty={<EmptyState icon={ScrollText} title={t('audit.empty')} description={t('audit.emptyText')} />} />
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="break-all">{selected?.action}</DialogTitle>
            <DialogDescription>{fmtDateTime(selected?.created_at)} · {selected?.user?.name || t('audit.system')} · {selected?.company?.name || t('audit.platform')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p><span className="text-muted-foreground">{t('audit.record')}: </span><span className="font-mono text-xs">{selected?.auditable_type ? `${selected.auditable_type}#${selected.auditable_id}` : '—'}</span></p>
              <p><span className="text-muted-foreground">{t('audit.ip')}: </span><span className="font-mono text-xs">{selected?.ip_address || '—'}</span></p>
              <p className="break-all text-xs text-muted-foreground sm:col-span-2">{selected?.user_agent}</p>
            </div>
            <JsonBlock title={t('audit.before')} value={selected?.old_values} />
            <JsonBlock title={t('audit.after')} value={selected?.new_values} />
            {!selected?.old_values && !selected?.new_values && <p className="text-sm text-muted-foreground">{t('audit.noChanges')}</p>}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}
