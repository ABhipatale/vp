import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Building2, MapPin, MoreHorizontal, Pencil, Plus, Trash2, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { useApi, useDebounced } from '@/hooks/useApi'
import { useMutation } from '@/hooks/useMutation'
import { cn, fmtDate, money, pct } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown'
import { SearchInput, Select } from '@/components/ui/input'
import { EmptyState, ErrorState, Progress, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'
import Tiles from './components/workforce/Tiles'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import SiteFormDialog from './components/workforce/SiteFormDialog'
import SiteCashSummary from './components/workforce/SiteCashSummary'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SITE_STATUSES } from './components/workforce/useLookups'

function SiteCard({ site, onOpen, onEdit, onDelete }) {
  const { t } = useTranslation('workforce')
  const f = site.finance || {}
  const profit = f.net_profit || 0
  const budgetPct = f.budget_used_percent ?? 0
  return (
    <Card onClick={onOpen} className="group flex cursor-pointer flex-col p-4 transition-colors hover:border-foreground/15 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Building2 className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{site.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{site.code ? `${site.code} · ` : ''}{site.client_name || t('sites.noClient')}</p>
        </div>
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={t('common:common.actions')}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onEdit}><Pencil />{t('siteForm.editTitle')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={onDelete}><Trash2 />{t('sites.archive')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <StatusBadge status={site.status} />
        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{t('sites.assigned', { count: site.employees_count })}</span>
        {site.latitude ? <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{t('sites.fence', { m: site.geofence_radius_m })}</span> : <span className="text-warning">{t('sites.noFence')}</span>}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3">
        <div><p className="text-[11px] text-muted-foreground">{t('pl.revenue')}</p><p className="text-sm font-semibold tabular">{money(f.revenue, { compact: true })}</p></div>
        <div><p className="text-[11px] text-muted-foreground">{t('pl.cost')}</p><p className="text-sm font-semibold tabular">{money(f.total_cost, { compact: true })}</p></div>
        <div>
          <p className="text-[11px] text-muted-foreground">{t('pl.profit')}</p>
          <p className={cn('flex items-center gap-1 text-sm font-semibold tabular', profit >= 0 ? 'text-success' : 'text-destructive')}>
            {profit >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{money(profit, { compact: true })}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex justify-between text-xs"><span className="text-muted-foreground">{t('sites.budgetUsed')}</span><span className="font-medium tabular">{f.budget ? t('sites.ofBudget', { pct: pct(budgetPct, 0), budget: money(f.budget, { compact: true }) }) : t('sites.noBudget')}</span></div>
        <Progress value={budgetPct} tone={budgetPct > 100 ? 'danger' : budgetPct > 80 ? 'warning' : 'primary'} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
        <span>{t('pl.margin')} <b className="text-foreground">{pct(f.profit_margin)}</b></span>
        <span>{t('pl.receivable')} <b className="text-foreground">{money(f.outstanding_receivable, { compact: true })}</b></span>
      </div>
      {(site.start_date || site.end_date) && <p className="mt-2 text-[11px] text-muted-foreground">{fmtDate(site.start_date)} → {fmtDate(site.end_date)}</p>}
    </Card>
  )
}

export default function Sites() {
  const [url, setUrl] = useSearchParams()
  const view = url.get('view') === 'cash' ? 'cash' : 'sites'
  const { t } = useTranslation('workforce')
  const nav = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebounced(search)
  const { data, loading, error, refetch } = useApi('/company/sites', { params: { search: q, status, page, per_page: 12 } })
  const [form, setForm] = useState({ open: false, site: null })
  const [del, setDel] = useState(null)
  const m = useMutation()

  const rows = data?.data || []
  const totals = rows.reduce((a, s) => ({
    revenue: a.revenue + (s.finance?.revenue || 0), cost: a.cost + (s.finance?.total_cost || 0), profit: a.profit + (s.finance?.net_profit || 0),
    receivable: a.receivable + (s.finance?.outstanding_receivable || 0),
  }), { revenue: 0, cost: 0, profit: 0, receivable: 0 })

  const archive = async () => {
    await m.run('delete', `/company/sites/${del.id}`, null, { success: t('sites.archived') })
    setDel(null)
    refetch()
  }

  return (
    <div className="animate-fade-in">
      <PageHeader title={t('common:nav.sites')} description={t('sites.subtitle')}
        actions={<Button className="max-sm:w-full" onClick={() => setForm({ open: true, site: null })}><Plus />{t('sites.new')}</Button>} />

      <Tabs value={view} onValueChange={(v) => setUrl(v === 'cash' ? { view: 'cash' } : {}, { replace: true })} className="mb-5">
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="sites">{t('cash.tabSites')}</TabsTrigger>
          <TabsTrigger value="cash">{t('cash.tab')}</TabsTrigger>
        </TabsList>
      </Tabs>

      {view === 'cash' ? <SiteCashSummary /> : (<>
      <Tiles className="mb-5" mobileCols="grid-cols-2" desktopCols="lg:grid-cols-4" loading={loading && !data} items={[
        { label: t('sites.revenueLifetime'), value: money(totals.revenue, { compact: true }), hint: t('sites.onThisPage'), tone: 'success' },
        { label: t('pl.totalCost'), value: money(totals.cost, { compact: true }), hint: t('pl.labourPlusExpenses') },
        { label: t('pl.netProfit'), value: money(totals.profit, { compact: true }), hint: totals.revenue ? t('pl.marginValue', { value: ((totals.profit / totals.revenue) * 100).toFixed(1) }) : undefined, tone: totals.profit >= 0 ? 'success' : 'danger' },
        { label: t('pl.receivable'), value: money(totals.receivable, { compact: true }), hint: t('pl.contractPending'), tone: 'warning' },
      ]} />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput className="sm:w-80" placeholder={t('sites.searchPh')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} placeholder={t('common:common.allStatuses')} className="sm:w-44">
          {SITE_STATUSES.map((s) => <option key={s} value={s}>{t(`common:status.${s}`)}</option>)}
        </Select>
      </div>

      {error && !data ? <ErrorState message={error} onRetry={refetch} /> : loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}</div>
      ) : rows.length === 0 ? (
        <Card><EmptyState icon={Building2} title={t('sites.empty')} description={t('sites.emptyText')}
          action={<Button size="sm" onClick={() => setForm({ open: true, site: null })}><Plus />{t('sites.new')}</Button>} /></Card>
      ) : (
        <div className={cn('grid gap-4 md:grid-cols-2 xl:grid-cols-3', loading && 'opacity-60')}>
          {rows.map((s) => (
            <SiteCard key={s.id} site={s} onOpen={() => nav(`/sites/${s.id}`)} onEdit={() => setForm({ open: true, site: s })} onDelete={() => setDel(s)} />
          ))}
        </div>
      )}

      {data && data.last_page > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2 text-sm">
          <Button variant="outline" size="icon-sm" aria-label={t('common:actions.previous')} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
          <span className="px-2 text-muted-foreground tabular">{data.current_page} / {data.last_page}</span>
          <Button variant="outline" size="icon-sm" aria-label={t('common:actions.next')} disabled={page >= data.last_page} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
        </div>
      )}
      </>)}

      <SiteFormDialog open={form.open} site={form.site} onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSaved={(res) => { refetch(); if (!form.site && res?.id) nav(`/sites/${res.id}`) }} />
      <ConfirmDialog open={!!del} onOpenChange={(v) => !v && setDel(null)} destructive loading={m.loading} onConfirm={archive}
        title={t('sites.archiveTitle', { name: del?.name })} confirmLabel={t('sites.archive')}
        description={t('sites.archiveText')} />
    </div>
  )
}
