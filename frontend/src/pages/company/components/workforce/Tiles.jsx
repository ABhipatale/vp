import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/misc'

/**
 * Compact KPI tiles that stay readable on a phone (3 per row) and grow to one row on desktop.
 * items: [{ label, value, hint?, tone?: 'danger'|'success'|'warning' }]
 */
const TONES = { danger: 'text-destructive', success: 'text-success', warning: 'text-warning' }

export default function Tiles({ items, loading, className, desktopCols = 'xl:grid-cols-6', mobileCols = 'grid-cols-3' }) {
  return (
    <div className={cn('grid', mobileCols, 'gap-px overflow-hidden rounded-xl border bg-border shadow-card', desktopCols, className)}>
      {items.map(({ label, value, hint, tone }) => (
        <div key={label} className="min-w-0 bg-card px-3 py-3.5 sm:px-4">
          <p className="truncate text-[11.5px] font-medium text-muted-foreground">{label}</p>
          {loading ? <Skeleton className="mt-1.5 h-6 w-14" /> : <p className={cn('mt-1 truncate text-[18px] font-semibold leading-tight tabular', TONES[tone])}>{value}</p>}
          {hint && !loading && <p className="mt-0.5 hidden truncate text-[11px] text-muted-foreground sm:block">{hint}</p>}
        </div>
      ))}
    </div>
  )
}
