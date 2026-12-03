import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, SlidersHorizontal } from 'lucide-react'
import { format, addMonths, parse } from 'date-fns'
import i18n from '@/i18n'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown'

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'other']
export const EXPENSE_CATEGORIES = ['material', 'transportation', 'equipment', 'subcontractor', 'other']
export const CLIENT_PAYMENT_TYPES = ['advance', 'milestone', 'running_bill', 'final', 'other']
export const CATEGORY_COLORS = {
  material: 'hsl(var(--chart-1))', transportation: 'hsl(var(--chart-3))', equipment: 'hsl(var(--chart-5))',
  subcontractor: 'hsl(var(--chart-4))', other: 'hsl(var(--chart-2))',
}

// Translated labels (components calling these use useTranslation, so they re-render on language change)
export const methodLabel = (m) => i18n.t(`common:payment.${m}`, { defaultValue: m })
export const categoryLabel = (c) => i18n.t(`common:expenseCategory.${c}`, { defaultValue: c })
export const clientTypeLabel = (c) => i18n.t(`finance:clientType.${c}`, { defaultValue: c })

let lookupCache = null
/** Sites / employees / shifts / projects for dropdowns (cached per session). */
export function useLookups() {
  const [data, setData] = useState(lookupCache)
  useEffect(() => {
    if (lookupCache) return
    api.get('/company/lookups').then((r) => { lookupCache = r.data; setData(r.data) }).catch(() => {})
  }, [])
  return data || { sites: [], employees: [], shifts: [], projects: [], departments: [] }
}
export const invalidateLookups = () => { lookupCache = null }

export function MethodSelect({ value, onChange, invalid }) {
  useTranslation()
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} invalid={invalid}>
      {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}
    </Select>
  )
}

/** ‹ Nov 2026 › month stepper with native month input. */
export function MonthPicker({ value, onChange, className }) {
  const { t } = useTranslation('finance')
  const shift = (n) => onChange(format(addMonths(parse(value, 'yyyy-MM', new Date()), n), 'yyyy-MM'))
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={() => shift(-1)} aria-label={t('shared.prevMonth')}><ChevronLeft /></Button>
      <Input type="month" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="min-w-0 flex-1 sm:w-[160px] sm:flex-none" />
      <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={() => shift(1)} aria-label={t('shared.nextMonth')}><ChevronRight /></Button>
    </div>
  )
}

export function DateRange({ from, to, onChange, className }) {
  const { t } = useTranslation('finance')
  return (
    <div className={cn('flex min-w-0 items-center gap-1.5', className)}>
      <Input type="date" value={from || ''} max={to || undefined} onChange={(e) => onChange({ from: e.target.value, to })} className="min-w-0 flex-1 sm:w-[150px] sm:flex-none" aria-label={t('shared.fromDate')} />
      <span className="shrink-0 text-xs text-muted-foreground">{t('shared.to')}</span>
      <Input type="date" value={to || ''} min={from || undefined} onChange={(e) => onChange({ from, to: e.target.value })} className="min-w-0 flex-1 sm:w-[150px] sm:flex-none" aria-label={t('shared.toDate')} />
    </div>
  )
}

/** Three-dot row menu; children are DropdownMenuItems. */
export function RowMenu({ children }) {
  const { t } = useTranslation('finance')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={(e) => e.stopPropagation()} aria-label={t('shared.rowActions')}><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Pagination meta from a Laravel paginator. */
export const pageMeta = (p) => (p ? { current_page: p.current_page, last_page: p.last_page, total: p.total, from: p.from, to: p.to } : null)

/** Compact two-line row for mobile card lists: left (title/sub) and right (value/sub). */
export function MobileRow({ left, leftSub, right, rightSub, lead, trail }) {
  return (
    <div className="flex items-center gap-3">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium">{left}</div>
        {leftSub && <div className="mt-0.5 truncate text-[12px] text-muted-foreground">{leftSub}</div>}
      </div>
      <div className="shrink-0 text-right">
        <div className="text-[13.5px] tabular">{right}</div>
        {rightSub && <div className="mt-0.5 flex justify-end text-[12px] text-muted-foreground">{rightSub}</div>}
      </div>
      {trail}
    </div>
  )
}

/** Filter toolbar: always open on tablet/desktop; on phones it folds behind one "Filters" row to keep the list in view. */
export function FilterBar({ children, activeCount = 0 }) {
  const { t } = useTranslation('finance')
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-2 px-4 text-[13.5px] font-medium sm:hidden">
        <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />{t('shared.filters')}
        {activeCount > 0 && <span className="rounded-full bg-primary px-1.5 py-px text-[10.5px] font-semibold text-primary-foreground">{activeCount}</span>}
        <ChevronDown className={cn('ml-auto h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      <div className={cn('flex-col gap-2 p-3 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:p-4', open ? 'flex border-t sm:border-t-0' : 'hidden')}>{children}</div>
    </div>
  )
}
