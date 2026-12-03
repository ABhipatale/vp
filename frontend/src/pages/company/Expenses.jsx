import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { FileText, Paperclip, Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate, money, today } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, Panel } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { DropdownMenuItem } from '@/components/ui/dropdown'
import { Field, Input, SearchInput, Select } from '@/components/ui/input'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'
import { DataTable } from '@/components/ui/table'
import { Donut, Legendish } from '@/components/charts'
import { CATEGORY_COLORS, DateRange, EXPENSE_CATEGORIES, MobileRow, RowMenu, categoryLabel, pageMeta, useLookups, FilterBar } from './components/finance/shared'

const EMPTY = { site_id: '', category: 'material', amount: '', expense_date: today(), vendor: '', description: '', reference: '' }
const TONE = { material: 'primary', transportation: 'warning', equipment: 'info', subcontractor: 'violet', other: 'neutral' }

export default function Expenses() {
  const { t } = useTranslation('finance')
  const lookups = useLookups()
  const [params0] = useSearchParams() // e.g. /expenses?site_id=3 from a site's page
  const [filters, setFilters] = useState({ search: '', site_id: params0.get('site_id') || '', category: '', from: '', to: '' })
  const [page, setPage] = useState(1)
  const search = useDebounced(filters.search)
  const params = { page, search: search || undefined, site_id: filters.site_id || undefined, category: filters.category || undefined, from: filters.from || undefined, to: filters.to || undefined }
  const { data, loading, error, refetch } = useApi('/company/expenses', { params })
  const [form, setForm] = useState(null)
  const [file, setFile] = useState(null)
  const [del, setDel] = useState(null)
  const m = useMutation()
  const set = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1) }

  const cats = EXPENSE_CATEGORIES.map((c) => ({ name: categoryLabel(c), value: Number(data?.by_category?.[c] || 0), color: CATEGORY_COLORS[c] })).filter((c) => c.value > 0)

  const open = (e) => { setFile(null); setForm(e ? { ...EMPTY, ...e, vendor: e.vendor || '', description: e.description || '', reference: e.reference || '' } : { ...EMPTY }) }

  const save = async () => {
    const fd = new FormData()
    for (const k of Object.keys(EMPTY)) if (form[k] != null) fd.append(k, form[k])
    if (file) fd.append('receipt', file)
    if (form.id) await m.run('post', `/company/expenses/${form.id}`, fd, { success: t('expenses.toast.updated') })
    else await m.run('post', '/company/expenses', fd, { success: t('expenses.toast.added') })
    setForm(null)
    refetch({ silent: true })
  }
  const remove = async () => {
    try { await m.run('delete', `/company/expenses/${del.id}`, null, { success: t('expenses.toast.deleted') }) } finally { setDel(null) }
    refetch({ silent: true })
  }

  const columns = [
    { key: 'expense_date', header: t('common:common.date'), render: (e) => fmtDate(e.expense_date) },
    { key: 'site', header: t('common:common.site'), render: (e) => <span className="block max-w-[200px] truncate font-medium">{e.site?.name}</span> },
    { key: 'category', header: t('common:common.category'), render: (e) => <Badge tone={TONE[e.category]}>{categoryLabel(e.category)}</Badge> },
    { key: 'vendor', header: t('expenses.cols.vendor'), render: (e) => (
      <div className="max-w-[260px]"><p className="truncate">{e.vendor || '—'}</p><p className="truncate text-[11px] text-muted-foreground">{e.description}</p></div>
    ) },
    { key: 'reference', header: t('expenses.cols.ref'), render: (e) => <span className="font-mono text-xs">{e.reference || '—'}</span> },
    { key: 'receipt', header: t('expenses.cols.receipt'), render: (e) => e.receipt_url
      ? <a href={e.receipt_url} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Paperclip className="h-3.5 w-3.5" />{t('common:actions.view')}</a>
      : <span className="text-xs text-muted-foreground">—</span> },
    { key: 'amount', header: t('common:common.amount'), align: 'right', render: (e) => <span className="font-semibold">{money(e.amount)}</span> },
    { key: 'actions', header: '', render: (e) => (
      <RowMenu>
        <DropdownMenuItem onSelect={() => open(e)}><Pencil />{t('common:actions.edit')}</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => setDel(e)}><Trash2 />{t('common:actions.delete')}</DropdownMenuItem>
      </RowMenu>
    ) },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title={t('expenses.title')} description={<span className="hidden sm:inline">{t('expenses.description')}</span>}
        actions={<Button className="w-full sm:w-auto" onClick={() => open(null)}><Plus />{t('expenses.add')}</Button>} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title={t('expenses.byCategory')} description={t('shared.currentFilters')} className="xl:order-2">
          {loading && !data ? <Skeleton className="h-[220px]" /> : cats.length ? (
            <div className="space-y-4">
              <Donut data={cats} money centerValue={money(data.total, { compact: true })} centerLabel={t('common:common.total')} />
              <Legendish items={cats.map((c) => ({ ...c, display: money(c.value) }))} />
            </div>
          ) : <EmptyState icon={Receipt} title={t('expenses.noSpend')} />}
        </Panel>

        <Card className="xl:col-span-2 xl:order-1">
          <FilterBar>
            <SearchInput placeholder={t('expenses.searchPh')} value={filters.search} onChange={(e) => set('search', e.target.value)} className="sm:w-56" />
            <Select value={filters.site_id} onChange={(e) => set('site_id', e.target.value)} placeholder={t('common:common.allSites')} className="sm:w-48">
              {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <Select value={filters.category} onChange={(e) => set('category', e.target.value)} placeholder={t('expenses.allCategories')} className="sm:w-40">
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
            </Select>
            <DateRange from={filters.from} to={filters.to} onChange={(r) => { setFilters((f) => ({ ...f, ...r })); setPage(1) }} />
          </FilterBar>
          <div className="flex items-center justify-between border-b bg-muted/20 px-4 py-2.5 text-[13px] sm:px-5">
            <span className="text-muted-foreground">{t('expenses.count', { count: data?.list?.total ?? 0 })}</span>
            <span>{t('common:common.total')} <b className="tabular">{money(data?.total)}</b></span>
          </div>
          <DataTable columns={columns} rows={data?.list?.data} loading={loading} error={error} onRetry={refetch} pagination={pageMeta(data?.list)} onPage={setPage}
            renderMobile={(e) => (
              <MobileRow left={e.vendor || e.description || categoryLabel(e.category)}
                leftSub={`${fmtDate(e.expense_date)} · ${e.site?.name || ''}`}
                right={<span className="font-semibold">{money(e.amount)}</span>}
                rightSub={<Badge tone={TONE[e.category]}>{categoryLabel(e.category)}</Badge>}
                trail={columns[columns.length - 1].render(e)} />
            )}
            empty={<EmptyState icon={Receipt} title={t('expenses.empty')} description={t('expenses.emptyText')}
              action={<Button size="sm" onClick={() => open(null)}><Plus />{t('expenses.add')}</Button>} />} />
        </Card>
      </div>

      <FormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? t('expenses.edit') : t('expenses.add')} onSubmit={save} loading={m.loading} submitLabel={form?.id ? t('common:actions.saveChanges') : t('expenses.add')}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('common:common.site')} required error={m.errors.site_id} className="sm:col-span-2">
              <Select value={form.site_id} onChange={(e) => setForm({ ...form, site_id: e.target.value })} placeholder={t('shared.selectSite')} required>
                {lookups.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.category')} required error={m.errors.category}>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
              </Select>
            </Field>
            <Field label={t('common:common.amount')} required error={m.errors.amount}><Input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></Field>
            <Field label={t('common:common.date')} required error={m.errors.expense_date}><Input type="date" max={today()} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} required /></Field>
            <Field label={t('expenses.vendor')} error={m.errors.vendor}><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></Field>
            <Field label={t('common:common.description')} error={m.errors.description} className="sm:col-span-2"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label={t('expenses.billRef')} error={m.errors.reference}><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
            <Field label={t('expenses.cols.receipt')} error={m.errors.receipt} hint={t('expenses.receiptHint')}>
              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input px-3 text-sm text-muted-foreground transition hover:border-primary hover:text-primary">
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{file ? file.name : form.receipt_url ? t('expenses.replaceReceipt') : t('expenses.uploadFile')}</span>
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </label>
            </Field>
          </div>
        )}
      </FormDialog>

      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} destructive title={t('expenses.confirmDelete')} confirmLabel={t('common:actions.delete')} loading={m.loading} onConfirm={remove}
        description={del ? t('expenses.confirmDeleteText', { amount: money(del.amount), category: categoryLabel(del.category), site: del.site?.name }) : ''} />
    </div>
  )
}
