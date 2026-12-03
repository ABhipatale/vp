import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Card } from './card'
import { Skeleton } from './misc'

export function PageHeader({ title, description, actions, children, className }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold tracking-[-0.02em] sm:text-[22px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13.5px] text-muted-foreground">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// Icon chips: brand blue by default; semantic tint only when the metric means something (loss, alert…)
const TONE_CHIP = {
  danger: 'bg-destructive/10 text-destructive ring-destructive/15',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  success: 'bg-success/10 text-success ring-success/20',
}

const VALUE_TONES = { danger: 'text-destructive', success: '', primary: '', warning: '', info: '', violet: '' }

function Trend({ trend }) {
  if (trend === undefined || trend === null) return null
  return (
    <span className={cn('inline-flex items-center gap-0.5 rounded px-1 text-[11px] font-medium', trend >= 0 ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive')}>
      {trend >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{Math.abs(trend).toFixed(1)}%
    </span>
  )
}

/** KPI card — restrained: muted icon, strong number, quiet hint. */
export function StatCard({ label, value, icon: Icon, tone, hint, trend, loading, className, onClick }) {
  return (
    <Card onClick={onClick} className={cn('group relative p-4 transition-colors sm:p-5', onClick && 'cursor-pointer hover:border-foreground/15 hover:bg-accent/30', className)}>
      <div className="flex items-center gap-2.5 text-[12.5px] font-medium text-muted-foreground">
        {Icon && <span className={cn('icon-chip h-7 w-7', TONE_CHIP[tone])}><Icon className="h-3.5 w-3.5" /></span>}
        <span className="truncate">{label}</span>
        {onClick && <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-60" />}
      </div>
      {loading ? <Skeleton className="mt-2.5 h-7 w-24" /> : (
        <p className={cn('mt-3 truncate text-[24px] font-semibold leading-none tracking-[-0.02em] tabular', tone === 'danger' && VALUE_TONES.danger)}>{value}</p>
      )}
      {(hint || trend !== undefined) && !loading && (
        <div className="mt-2 flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Trend trend={trend} />
          {hint && <span className="truncate">{hint}</span>}
        </div>
      )}
    </Card>
  )
}

/**
 * Grouped metrics in one card with hairline dividers (Stripe-style).
 * items: [{ label, value, hint, icon, onClick, tone }]
 */
export function MetricStrip({ items, loading, className, title, action }) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      {title && (
        <div className="flex items-center justify-between border-b bg-muted/30 px-5 py-3">
          <p className="text-[13px] font-semibold">{title}</p>
          {action}
        </div>
      )}
      <div className={cn('grid grid-cols-2 divide-border', items.length >= 5 ? 'lg:grid-cols-5' : items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        '[&>*]:border-b [&>*]:border-r [&>*:nth-child(2n)]:border-r-0 lg:[&>*]:border-b-0 lg:[&>*]:border-r lg:[&>*:last-child]:border-r-0 lg:[&>*:nth-child(2n)]:border-r')}>
        {items.map((m, i) => {
          const Comp = m.onClick ? 'button' : 'div'
          return (
            <Comp key={m.label} onClick={m.onClick}
              className={cn('group min-w-0 px-4 py-4 text-left transition-colors sm:px-5', m.onClick && 'hover:bg-accent/40',
                items.length % 2 === 1 && i === items.length - 1 && 'col-span-2 border-r-0 lg:col-span-1')}>
              <div className="flex items-center gap-2 text-[12px] font-medium text-muted-foreground">
                {m.icon && <span className={cn('icon-chip h-6 w-6', TONE_CHIP[m.tone])}><m.icon className="h-3.5 w-3.5" /></span>}
                <span className="truncate">{m.label}</span>
              </div>
              {loading ? <Skeleton className="mt-2.5 h-6 w-20" /> : (
                <p className={cn('mt-2 truncate text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular', m.tone === 'danger' && 'text-destructive', m.tone === 'success' && 'text-success')}>{m.value}</p>
              )}
              {m.hint && !loading && <p className="mt-1 truncate text-[12px] text-muted-foreground">{m.hint}</p>}
            </Comp>
          )
        })}
      </div>
    </Card>
  )
}

/** Toolbar row for filters above tables. */
export function Toolbar({ children, className }) {
  return <div className={cn('flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4', className)}>{children}</div>
}
