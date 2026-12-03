import { cva } from 'class-variance-authority'
import { useTranslation } from 'react-i18next'
import { cn, titleCase } from '@/lib/utils'

const badgeVariants = cva('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap', {
  variants: {
    tone: {
      neutral: 'bg-muted text-muted-foreground ring-border',
      primary: 'bg-primary/10 text-primary ring-primary/20',
      success: 'bg-success/10 text-success ring-success/20',
      warning: 'bg-warning/10 text-warning ring-warning/25',
      danger: 'bg-destructive/10 text-destructive ring-destructive/20',
      info: 'bg-info/10 text-info ring-info/25',
      violet: 'bg-purple-500/10 text-purple-700 ring-purple-500/20 dark:text-purple-300',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export function Badge({ className, tone, dot, children, ...props }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

const TONES = {
  // attendance
  present: 'success', late: 'warning', half_day: 'info', absent: 'danger', on_leave: 'violet', holiday: 'neutral', overtime: 'primary',
  working: 'success', completed: 'neutral', not_punched: 'neutral',
  // approval / requests
  approved: 'success', pending: 'warning', rejected: 'danger', cancelled: 'neutral',
  // entities
  active: 'success', inactive: 'neutral', terminated: 'danger', suspended: 'danger', planning: 'info', on_hold: 'warning',
  // payroll / money
  draft: 'neutral', finalized: 'info', partially_paid: 'warning', paid: 'success',
  outstanding: 'warning', partially_recovered: 'info', recovered: 'success',
  // subscription
  trial: 'info', past_due: 'danger', expired: 'neutral',
}
export function StatusBadge({ status, className, label }) {
  const { t } = useTranslation()
  if (!status) return null
  return <Badge tone={TONES[status] || 'neutral'} dot className={className}>{label || t(`status.${status}`, { defaultValue: titleCase(status) })}</Badge>
}
