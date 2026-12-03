import { cn } from '@/lib/utils'

export const Card = ({ className, ...p }) => <div className={cn('min-w-0 rounded-xl border bg-card text-card-foreground shadow-card', className)} {...p} />
export const CardHeader = ({ className, ...p }) => <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...p} />
export const CardTitle = ({ className, ...p }) => <h3 className={cn('text-[14px] font-semibold leading-none tracking-tight', className)} {...p} />
export const CardDescription = ({ className, ...p }) => <p className={cn('text-[12.5px] text-muted-foreground', className)} {...p} />
export const CardContent = ({ className, ...p }) => <div className={cn('p-5 pt-0', className)} {...p} />
export const CardFooter = ({ className, ...p }) => <div className={cn('flex items-center p-5 pt-0', className)} {...p} />

/** Card with title row + optional action on the right. */
export function Panel({ title, description, action, children, className, bodyClassName }) {
  return (
    <Card className={className}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="min-w-0">
            {title && <CardTitle>{title}</CardTitle>}
            {description && <CardDescription className="mt-1.5">{description}</CardDescription>}
          </div>
          {action}
        </div>
      )}
      <div className={cn('p-5 pt-0', bodyClassName)}>{children}</div>
    </Card>
  )
}
