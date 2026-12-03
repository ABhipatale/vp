import { forwardRef } from 'react'
import * as LabelPrimitive from '@radix-ui/react-label'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

const base = 'flex w-full rounded-lg border border-input bg-card px-3 text-sm shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50'

export const Input = forwardRef(({ className, invalid, ...props }, ref) => (
  <input ref={ref} className={cn(base, 'h-11 py-1 sm:h-9 file:border-0 file:bg-transparent file:text-sm file:font-medium', invalid && 'border-destructive focus-visible:ring-destructive/30', className)} {...props} />
))
Input.displayName = 'Input'

export const Textarea = forwardRef(({ className, invalid, ...props }, ref) => (
  <textarea ref={ref} className={cn(base, 'min-h-[80px] py-2', invalid && 'border-destructive', className)} {...props} />
))
Textarea.displayName = 'Textarea'

export const Select = forwardRef(({ className, invalid, children, placeholder, ...props }, ref) => (
  <div className="relative">
    <select ref={ref} className={cn(base, 'h-11 appearance-none pr-8 sm:h-9', invalid && 'border-destructive', className)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
  </div>
))
Select.displayName = 'Select'

export const Label = forwardRef(({ className, ...props }, ref) => (
  <LabelPrimitive.Root ref={ref} className={cn('text-[13px] font-medium leading-none text-foreground/90', className)} {...props} />
))
Label.displayName = 'Label'

/** Label + control + error/hint. */
export function Field({ label, error, hint, required, className, children, htmlFor }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <Label htmlFor={htmlFor}>{label}{required && <span className="ml-0.5 text-destructive">*</span>}</Label>}
      {children}
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function SearchInput({ className, ...props }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input className="pl-9" type="search" {...props} />
    </div>
  )
}
