import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Button } from './button'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export function DialogContent({ className, children, size = 'md', ...props }) {
  const { t } = useTranslation()
  const sizes = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden border bg-card shadow-elevated focus:outline-none',
          'bottom-0 left-0 rounded-t-2xl data-[state=open]:animate-fade-in',
          // Desktop: center with inset-0 + margin:auto (no transforms, so animations can't displace it)
          'sm:inset-0 sm:m-auto sm:h-fit sm:rounded-2xl sm:data-[state=open]:animate-scale-in',
          sizes[size], className,
        )}
        {...props}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" aria-hidden />
        {children}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground opacity-70 transition hover:bg-accent hover:opacity-100">
          <X className="h-4 w-4" /><span className="sr-only">{t('actions.close')}</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export const DialogHeader = ({ className, ...p }) => <div className={cn('space-y-1.5 border-b px-6 py-4 pr-12', className)} {...p} />
export const DialogBody = ({ className, ...p }) => <div className={cn('flex-1 overflow-y-auto px-6 py-5 scrollbar-thin', className)} {...p} />
export const DialogFooter = ({ className, ...p }) => <div className={cn('flex flex-col-reverse gap-2 border-t bg-muted/30 px-6 py-3.5 sm:flex-row sm:justify-end pb-safe sm:pb-3.5', className)} {...p} />
export const DialogTitle = ({ className, ...p }) => <DialogPrimitive.Title className={cn('text-base font-semibold', className)} {...p} />
export const DialogDescription = ({ className, ...p }) => <DialogPrimitive.Description className={cn('text-[13px] text-muted-foreground', className)} {...p} />

/** Form dialog: header + scrollable body + footer with submit. */
export function FormDialog({ open, onOpenChange, title, description, children, onSubmit, submitLabel, loading, size, submitVariant }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size={size}>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit?.(e) }} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogBody>{children}</DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('actions.cancel')}</Button>
            <Button type="submit" loading={loading} variant={submitVariant}>{submitLabel || t('actions.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, destructive, loading, onConfirm, children }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader className="border-0 pb-0">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children && <DialogBody className="pt-3">{children}</DialogBody>}
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('actions.cancel')}</Button>
          <Button variant={destructive ? 'destructive' : 'default'} loading={loading} onClick={onConfirm}>{confirmLabel || t('actions.confirm')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
