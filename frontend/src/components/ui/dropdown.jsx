import * as DM from '@radix-ui/react-dropdown-menu'
import { cn } from '@/lib/utils'

export const DropdownMenu = DM.Root
export const DropdownMenuTrigger = DM.Trigger

export function DropdownMenuContent({ className, align = 'end', sideOffset = 6, ...props }) {
  return (
    <DM.Portal>
      <DM.Content align={align} sideOffset={sideOffset}
        className={cn('z-50 min-w-[11rem] overflow-hidden rounded-xl border bg-popover p-1 text-popover-foreground shadow-elevated data-[state=open]:animate-scale-in', className)} {...props} />
    </DM.Portal>
  )
}

export function DropdownMenuItem({ className, destructive, ...props }) {
  return (
    <DM.Item className={cn('relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors focus:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground',
      destructive && 'text-destructive focus:bg-destructive/10 [&_svg]:text-destructive', className)} {...props} />
  )
}
export const DropdownMenuLabel = ({ className, ...p }) => <DM.Label className={cn('px-2.5 py-1.5 text-xs font-medium text-muted-foreground', className)} {...p} />
export const DropdownMenuSeparator = ({ className, ...p }) => <DM.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...p} />
