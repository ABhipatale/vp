import * as T from '@radix-ui/react-tabs'
import { cn } from '@/lib/utils'

export const Tabs = T.Root
export const TabsList = ({ className, ...p }) => (
  <T.List className={cn('inline-flex h-9 max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground scrollbar-thin', className)} {...p} />
)
export const TabsTrigger = ({ className, ...p }) => (
  <T.Trigger className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-[13px] font-medium transition-all hover:text-foreground focus-visible:outline-none data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm [&_svg]:size-3.5', className)} {...p} />
)
export const TabsContent = ({ className, ...p }) => <T.Content className={cn('mt-4 focus-visible:outline-none data-[state=active]:animate-fade-in', className)} {...p} />

/** Lightweight segmented control. */
export function Segmented({ value, onChange, options, className }) {
  return (
    <div className={cn('inline-flex rounded-lg bg-muted p-0.5', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cn('rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition', value === o.value && 'bg-card text-foreground shadow-sm')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
