import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HandCoins, Pencil, Plus, Trash2, TrendingDown, Undo2, Wallet } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, money, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { DropdownMenuItem } from '@/components/ui/dropdown'
import { Field, Input, SearchInput, Select } from '@/components/ui/input'
import { Avatar, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { PageHeader, StatCard } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { DateRange, MethodSelect, MobileRow, RowMenu, methodLabel, pageMeta, useLookups, FilterBar } from './components/finance/shared'

const EMPTY = { employee_id: '', site_id: '', amount: '', given_on: today(), payment_method: 'cash', reference: '', notes: '' }

export default function Advances() {
  const { t: tr } = useTranslation('finance')
  const lookups = useLookups()
  const [filters, setFilters] = useState({ search: '', employee_id: '', status: '', from: '', to: '' })
  const [page, setPage] = useState(1)
  const search = useDebounced(filters.search)
  const params = { page, search: search || undefined, employee_id: filters.employee_id || undefined, status: filters.status || undefined, from: filters.from || undefined, to: filters.to || undefined }
  const { data, loading, error, refetch } = useApi('/company/advances', { params })
  const [form, setForm] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const t = data?.totals || {}
  const first = loading && !data
  const set = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1) }

  const save = async () => {
    const body = { ...form, amount: Number(form.amount), site_id: form.site_id || null }
    if (form.id) await m.run('put', `/company/advances/${form.id}`, body, { success: tr('advances.toast.updated') })
    else await m.run('post', '/company/advances', body, { success: tr('advances.toast.recorded') })
    setForm(null)
    refetch({ silent: true })
  }
  const remove = async () => {
    try { await m.run('delete', `/company/advances/${del.id}`, null, { success: tr('advances.toast.deleted') }) } finally { setDel(null) }
    refetch({ silent: true })
  }

  const columns = [
    { key: 'given_on', header: tr('common:common.date'), render: (a) => fmtDate(a.given_on) },
    { key: 'employee', header: tr('common:common.employee'), render: (a) => (
      <div className="flex items-center gap-2.5"><Avatar name={a.employee?.name} className="h-7 w-7" />
        <div><p className="font-medium">{a.employee?.name}</p><p className="text-[11px] text-muted-foreground">{a.site?.name || a.employee?.employee_code}</p></div></div>
    ) },
    { key: 'method', header: tr('common:common.method'), render: (a) => <div><p>{methodLabel(a.payment_method)}</p>{a.reference && <p className="font-mono text-[11px] text-muted-foreground">{a.reference}</p>}</div> },
    { key: 'amount', header: tr('common:common.amount'), align: 'right', render: (a) => <span className="font-semibold">{money(a.amount)}</span> },
    { key: 'recovered', header: tr('advances.cols.recovered'), align: 'right', render: (a) => (
      <div className="ml-auto w-24"><p>{money(a.recovered_amount)}</p><Progress value={(a.recovered_amount / a.amount) * 100} tone="success" className="mt-1 h-1" /></div>
    ) },
    { key: 'balance', header: tr('advances.cols.balance'), align: 'right', render: (a) => <span className={a.balance > 0 ? 'font-semibold text-warning' : 'text-muted-foreground'}>{money(a.balance)}</span> },
    { key: 'status', header: tr('common:common.status'), render: (a) => <StatusBadge status={a.status} /> },
    { key: 'actions', header: '', render: (a) => (
      <RowMenu>
        <DropdownMenuItem onSelect={() => setForm({ ...EMPTY, ...a, site_id: a.site_id || '', reference: a.reference || '', notes: a.notes || '' })}><Pencil />{tr('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuItem destructive disabled={a.recovered_amount > 0} onSelect={() => setDel(a)}><Trash2 />{a.recovered_amount > 0 ? tr('advances.cannotDelete') : tr('common:actions.delete')}</DropdownMenuItem>
      </RowMenu>
    ) },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title={tr('advances.title')} description={<span className="hidden sm:inline">{tr('advances.description')}</span>}
        actions={<Button className="w-full sm:w-auto" onClick={() => setForm({ ...EMPTY })}><Plus />{tr('advances.give')}</Button>} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label={tr('advances.stats.given')} value={money(t.given, { compact: true })} icon={HandCoins} loading={first} hint={tr('advances.stats.allTime')} />
        <StatCard label={tr('advances.stats.recovered')} value={money(t.recovered, { compact: true })} icon={Undo2} loading={first} hint={t.given ? tr('advances.stats.recoveredPct', { pct: Math.round((t.recovered / t.given) * 100) }) : '—'} />
        <StatCard label={tr('advances.stats.outstanding')} value={money(t.outstanding, { compact: true })} icon={TrendingDown} loading={first} hint={tr('advances.stats.employees', { count: data?.balances?.length || 0 })} className="col-span-2 lg:col-span-1" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <FilterBar>
            <SearchInput placeholder={tr('payroll.searchEmployee')} value={filters.search} onChange={(e) => set('search', e.target.value)} className="sm:w-52" />
            <Select value={filters.status} onChange={(e) => set('status', e.target.value)} placeholder={tr('common:common.allStatuses')} className="sm:w-44">
              {['outstanding', 'partially_recovered', 'recovered'].map((x) => <option key={x} value={x}>{tr(`common:status.${x}`)}</option>)}
            </Select>
            <DateRange from={filters.from} to={filters.to} onChange={(r) => { setFilters((f) => ({ ...f, ...r })); setPage(1) }} />
          </FilterBar>
          <DataTable columns={columns} rows={data?.list?.data} loading={loading} error={error} onRetry={refetch} pagination={pageMeta(data?.list)} onPage={setPage}
            renderMobile={(a) => (
              <MobileRow lead={<Avatar name={a.employee?.name} className="h-8 w-8" />} left={a.employee?.name}
                leftSub={`${fmtDate(a.given_on)} · ${methodLabel(a.payment_method)}`}
                right={<span className="font-semibold">{money(a.amount)}</span>}
                rightSub={a.balance > 0 ? <span className="text-warning">{tr('advances.balanceShort', { amount: money(a.balance) })}</span> : <StatusBadge status={a.status} />}
                trail={columns[columns.length - 1].render(a)} />
            )}
            empty={<EmptyState icon={HandCoins} title={tr('advances.empty')} description={tr('advances.emptyText')}
              action={<Button size="sm" onClick={() => setForm({ ...EMPTY })}><Plus />{tr('advances.give')}</Button>} />} />
        </Card>

        <Panel title={tr('advances.byEmployee')} description={tr('advances.byEmployeeText')} bodyClassName="px-0 pb-2">
          {first ? <div className="space-y-3 px-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
            : data?.balances?.length ? (
              <ul className="divide-y">
                {data.balances.map((b) => (
                  <li key={b.employee_id}>
                    <button onClick={() => set('employee_id', filters.employee_id == b.employee_id ? '' : String(b.employee_id))}
                      className={`flex w-full items-center gap-3 px-5 py-2.5 text-left transition hover:bg-muted/40 ${filters.employee_id == b.employee_id ? 'bg-primary/5' : ''}`}>
                      <Avatar name={b.employee?.name} className="h-7 w-7" />
                      <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{b.employee?.name}</p><p className="text-[11px] text-muted-foreground">{tr('advances.count', { count: b.count })}</p></div>
                      <span className="text-[13px] font-semibold tabular text-warning">{money(b.balance)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <EmptyState icon={Wallet} title={tr('advances.nothing')} description={tr('advances.nothingText')} />}
        </Panel>
      </div>

      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? tr('advances.edit') : tr('advances.give')} description={tr('advances.formText')}
        onSubmit={save} loading={m.loading} submitLabel={form?.id ? tr('common:actions.saveChanges') : tr('advances.record')}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('common:common.employee')} required error={m.errors.employee_id} className="sm:col-span-2">
              <Select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} placeholder={tr('shared.selectEmployee')} required>
                {lookups.employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.employee_code})</option>)}
              </Select>
            </Field>
            <Field label={tr('common:common.amount')} required error={m.errors.amount}><Input type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
            <Field label={tr('advances.givenOn')} required error={m.errors.given_on}><Input type="date" max={today()} value={form.given_on} onChange={(e) => setForm({ ...form, given_on: e.target.value })} required /></Field>
            <Field label={tr('shared.paymentMethod')} required error={m.errors.payment_method}><MethodSelect value={form.payment_method} onChange={(v) => setForm({ ...form, payment_method: v })} /></Field>
            <Field label={tr('shared.txnReference')} error={m.errors.reference}><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder={tr('shared.utrPh')} /></Field>
            <Field label={tr('shared.siteOptional')} error={m.errors.site_id}>
              <Select value={form.site_id} onChange={(e) => setForm({ ...form, site_id: e.target.value })} placeholder="—">
                {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label={tr('common:common.notes')} error={m.errors.notes}><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            {form.id && form.recovered_amount > 0 && <p className="text-xs text-muted-foreground sm:col-span-2">{tr('advances.recoveredNote', { amount: money(form.recovered_amount) })}</p>}
          </div>
        )}
      </FormDialog>

      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={tr('advances.confirmDelete')} confirmLabel={tr('common:actions.delete')} loading={m.loading} onConfirm={remove}
        description={del ? tr('advances.confirmDeleteText', { amount: money(del.amount), name: del.employee?.name, date: fmtDate(del.given_on) }) : ''} />
    </div>
  )
}
