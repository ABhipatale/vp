import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { EmptyState, ErrorState, Skeleton } from './misc'

export const Table = ({ className, ...p }) => (
  <div className="relative w-full overflow-x-auto scrollbar-thin"><table className={cn('w-full caption-bottom text-sm', className)} {...p} /></div>
)
export const THead = ({ className, ...p }) => <thead className={cn('[&_tr]:border-b', className)} {...p} />
export const TBody = ({ className, ...p }) => <tbody className={cn('[&_tr:last-child]:border-0', className)} {...p} />
export const TR = ({ className, ...p }) => <tr className={cn('border-b transition-colors hover:bg-muted/40', className)} {...p} />
export const TH = ({ className, ...p }) => <th className={cn('h-10 whitespace-nowrap bg-muted/40 px-4 text-left align-middle text-[11px] font-semibold uppercase tracking-wider text-muted-foreground first:pl-5 last:pr-5', className)} {...p} />
export const TD = ({ className, ...p }) => <td className={cn('whitespace-nowrap px-4 py-3 align-middle first:pl-5 last:pr-5', className)} {...p} />

/**
 * columns: [{ key, header, render?: (row) => node, className?, align?: 'right' }]
 * pagination: Laravel paginator meta { current_page, last_page, total, from, to }
 * renderMobile: optional (row) => node — on phones (< sm) rows render as a stacked card list instead of a wide table.
 */
export function DataTable({ columns, rows, loading, error, onRetry, empty, pagination, onPage, rowKey = 'id', onRowClick, className, skeletonRows = 6, renderMobile }) {
  const { t } = useTranslation()
  return (
    <div className={className}>
      {renderMobile && (
        <ul className="divide-y sm:hidden">
          {loading && !rows?.length
            ? Array.from({ length: Math.min(skeletonRows, 4) }).map((_, i) => <li key={i} className="space-y-2 px-4 py-3.5"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-24" /></li>)
            : rows?.map((row, i) => (
                <li key={row[rowKey] ?? i} onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn('px-4 py-3.5', onRowClick && 'cursor-pointer active:bg-muted/60', loading && 'opacity-60')}>
                  {renderMobile(row)}
                </li>
              ))}
        </ul>
      )}
      <Table className={cn(renderMobile && 'max-sm:hidden')}>
        <THead>
          <tr>{columns.map((c) => <TH key={c.key} className={cn(c.align === 'right' && 'text-right', c.headerClassName)}>{c.header}</TH>)}</tr>
        </THead>
        <TBody>
          {loading && !rows?.length
            ? Array.from({ length: skeletonRows }).map((_, i) => (
                <TR key={i} className="hover:bg-transparent">
                  {columns.map((c, j) => <TD key={c.key}><Skeleton className={cn('h-4', j === 0 ? 'w-36' : 'w-20', c.align === 'right' && 'ml-auto')} /></TD>)}
                </TR>
              ))
            : rows?.map((row, i) => (
                <TR key={row[rowKey] ?? i} onClick={onRowClick ? () => onRowClick(row) : undefined} className={cn(onRowClick && 'cursor-pointer', loading && 'opacity-60')}>
                  {columns.map((c) => <TD key={c.key} className={cn(c.align === 'right' && 'text-right tabular', c.className)}>{c.render ? c.render(row) : row[c.key] ?? '—'}</TD>)}
                </TR>
              ))}
        </TBody>
      </Table>
      {error && !loading && <div className="p-5"><ErrorState message={error} onRetry={onRetry} /></div>}
      {!loading && !error && !rows?.length && (empty || <EmptyState icon={Inbox} title={t('table.noRecords')} description={t('table.tryFilters')} />)}
      {pagination && pagination.last_page > 1 && (
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3 text-xs text-muted-foreground">
          <span className="[&_b]:font-semibold [&_b]:text-foreground"><Trans i18nKey="table.showing" values={{ from: pagination.from, to: pagination.to, total: pagination.total }} components={{ b: <b /> }} /></span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="icon-sm" aria-label={t('actions.previous')} disabled={pagination.current_page <= 1} onClick={() => onPage(pagination.current_page - 1)}><ChevronLeft /></Button>
            <span className="px-2 tabular">{pagination.current_page} / {pagination.last_page}</span>
            <Button variant="outline" size="icon-sm" aria-label={t('actions.next')} disabled={pagination.current_page >= pagination.last_page} onClick={() => onPage(pagination.current_page + 1)}><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  )
}
