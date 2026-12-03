import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Eye, KeyRound, MoreHorizontal, Pencil, Trash2, UserPlus, Users, UserX, SlidersHorizontal, ChevronDown } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown'
import { SearchInput, Select } from '@/components/ui/input'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { PageHeader, Toolbar } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import EmployeeFormDialog from './components/workforce/EmployeeFormDialog'
import { useLookups } from './components/workforce/useLookups'
import { wageLabel } from './components/workforce/wage'

export default function Employees() {
  const { t } = useTranslation('workforce')
  const nav = useNavigate()
  const { sites, departments } = useLookups()
  const [search, setSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [filters, setFilters] = useState({ status: 'active', site_id: '', department: '' })
  const [page, setPage] = useState(1)
  const q = useDebounced(search)
  const { data, loading, error, refetch } = useApi('/company/employees', { params: { search: q, ...filters, page, per_page: 15 } })
  const [urlParams, setUrlParams] = useSearchParams()
  const [form, setForm] = useState({ open: urlParams.get('new') === '1', employee: null }) // /employees?new=1 opens "Add worker"
  useEffect(() => {
    if (urlParams.get('new') === '1') setUrlParams((p) => { const n = new URLSearchParams(p); n.delete('new'); return n }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [confirm, setConfirm] = useState(null)
  const m = useMutation()

  const setFilter = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1) }

  const deactivate = async () => {
    const { type, employee } = confirm
    if (type === 'delete') await m.run('delete', `/company/employees/${employee.id}`, null, { success: t('employees.removed') })
    else await m.run('put', `/company/employees/${employee.id}`, { ...employee, shift_id: employee.shift_id, status: 'inactive' }, { success: t('employees.deactivated') })
    setConfirm(null)
    refetch()
  }

  const loginBadge = (e) => e.user
    ? <Badge tone={e.user.is_active ? 'success' : 'neutral'} dot>{e.user.is_active ? t('employees.loginEnabled') : t('employees.loginDisabled')}</Badge>
    : <span className="text-xs text-muted-foreground">{t('employees.noLogin')}</span>

  const rowMenu = (e) => (
    <div onClick={(ev) => ev.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('common:common.actions')}><MoreHorizontal /></Button></DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => nav(`/employees/${e.id}`)}><Eye />{t('employees.viewProfile')}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setForm({ open: true, employee: e })}><Pencil />{t('employees.editDetails')}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => nav(`/employees/${e.id}?tab=account`)}><KeyRound />{t('employees.manageLogin')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {e.status === 'active' && <DropdownMenuItem onSelect={() => setConfirm({ type: 'deactivate', employee: e })}><UserX />{t('employees.deactivate')}</DropdownMenuItem>}
          <DropdownMenuItem destructive onSelect={() => setConfirm({ type: 'delete', employee: e })}><Trash2 />{t('common:actions.remove')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  const columns = [
    {
      key: 'name', header: t('common:common.employee'),
      render: (e) => (
        <div className="flex items-center gap-3">
          <Avatar name={e.name} className="h-8 w-8" />
          <div className="min-w-0">
            <p className="truncate font-medium">{e.name}</p>
            <p className="text-xs text-muted-foreground">{e.employee_code}{e.phone ? ` · ${e.phone}` : ''}</p>
          </div>
        </div>
      ),
    },
    { key: 'designation', header: t('employees.role'), render: (e) => <div><p>{e.designation || '—'}</p><p className="text-xs text-muted-foreground">{e.department}</p></div> },
    { key: 'site', header: t('common:common.site'), render: (e) => e.active_assignment?.site?.name ? <span className="block max-w-[200px] truncate">{e.active_assignment.site.name}</span> : <Badge tone="warning">{t('common:common.unassigned')}</Badge> },
    { key: 'wage', header: t('employees.wage'), render: (e) => wageLabel(e.salary) },
    { key: 'login', header: t('employees.appLogin'), render: loginBadge },
    { key: 'joining_date', header: t('employees.joined'), render: (e) => <span className="text-muted-foreground">{fmtDate(e.joining_date)}</span> },
    { key: 'status', header: t('common:common.status'), render: (e) => <StatusBadge status={e.status} /> },
    { key: 'actions', header: '', align: 'right', render: rowMenu },
  ]

  const renderMobile = (e) => (
    <div className="flex items-start gap-3">
      <Avatar name={e.name} className="mt-0.5 h-9 w-9" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium">{e.name}</p>
            <p className="truncate text-xs text-muted-foreground">{e.employee_code} · {e.designation || '—'}</p>
          </div>
          <div className="-mr-2 -mt-1 flex shrink-0 items-center gap-1"><StatusBadge status={e.status} />{rowMenu(e)}</div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
          <span className="truncate text-muted-foreground">{e.active_assignment?.site?.name || t('common:common.unassigned')}</span>
          <span className="tabular">{wageLabel(e.salary)}</span>
          {loginBadge(e)}
        </div>
      </div>
    </div>
  )

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('employees.title')} description={data ? t('employees.matching', { count: data.total }) : t('employees.subtitle')}
        actions={<Button className="max-sm:w-full" onClick={() => setForm({ open: true, employee: null })}><UserPlus />{t('employees.add')}</Button>} />

      <Card className="overflow-hidden">
        <Toolbar>
          <SearchInput className="sm:w-72" placeholder={t('employees.searchPh')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          <button type="button" onClick={() => setShowFilters((v) => !v)} className="flex h-11 items-center justify-center gap-2 rounded-lg border bg-card text-[13.5px] font-medium sm:hidden">
            <SlidersHorizontal className="h-4 w-4" />{t('records.moreFilters')}
            {(filters.site_id || filters.department || filters.status !== 'active') && <span className="h-2 w-2 rounded-full bg-primary" />}
            <ChevronDown className={cn('h-4 w-4 transition', showFilters && 'rotate-180')} />
          </button>
          <div className={cn('grid-cols-1 gap-2 sm:flex', showFilters ? 'grid' : 'hidden sm:flex')}>
            <Select value={filters.status} onChange={setFilter('status')} placeholder={t('common:common.allStatuses')} className="sm:w-36">
              {['active', 'inactive', 'terminated'].map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}
            </Select>
            <Select value={filters.site_id} onChange={setFilter('site_id')} placeholder={t('common:common.allSites')} className="sm:w-48">
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <Select value={filters.department} onChange={setFilter('department')} placeholder={t('employees.allDepartments')} className="sm:w-40">
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          </div>
        </Toolbar>
        <DataTable columns={columns} rows={data?.data} loading={loading} error={error} onRetry={refetch} renderMobile={renderMobile}
          pagination={data} onPage={setPage} onRowClick={(e) => nav(`/employees/${e.id}`)}
          empty={<EmptyState icon={Users} title={t('employees.empty')} description={search || filters.site_id ? t('employees.emptyFiltered') : t('employees.emptyText')}
            action={<Button size="sm" onClick={() => setForm({ open: true, employee: null })}><UserPlus />{t('employees.add')}</Button>} />} />
      </Card>

      <EmployeeFormDialog open={form.open} employee={form.employee} onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSaved={(res) => { refetch(); if (!form.employee && res?.id) nav(`/employees/${res.id}`) }} />

      <ConfirmDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)} loading={m.loading} onConfirm={deactivate} destructive
        title={confirm?.type === 'delete' ? t('employees.removeTitle', { name: confirm?.employee.name }) : t('employees.deactivateTitle', { name: confirm?.employee.name })}
        confirmLabel={confirm?.type === 'delete' ? t('employees.removeConfirm') : t('employees.deactivate')}
        description={confirm?.type === 'delete' ? t('employees.removeText') : t('employees.deactivateText')} />
    </div>
  )
}
