import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { CornerDownLeft, Search } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { NAV } from './nav'

/** ⌘K / Ctrl+K quick navigation. */
export default function CommandMenu({ open, onOpenChange }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)

  const items = useMemo(() => (NAV[user?.role] || []).flatMap((g) => g.items.map((i) => ({ ...i, name: t(`nav.${i.label}`), sectionName: t(`nav.sections.${g.section}`) })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    , [user, t])
  const results = items.filter((i) => `${i.name} ${i.sectionName} ${i.label}`.toLowerCase().includes(q.toLowerCase()))

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); onOpenChange(!open) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])
  useEffect(() => { if (open) { setQ(''); setActive(0) } }, [open])
  useEffect(() => { setActive(0) }, [q])

  const go = (i) => { onOpenChange(false); nav(i.to) }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed inset-x-0 top-[12vh] z-50 mx-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-xl border bg-popover shadow-elevated data-[state=open]:animate-scale-in">
          <DialogPrimitive.Title className="sr-only">{t('layout.quickNav')}</DialogPrimitive.Title>
          <div className="flex items-center gap-2.5 border-b px-4">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('layout.jumpTo')}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
                if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
                if (e.key === 'Enter' && results[active]) go(results[active])
              }}
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">ESC</kbd>
          </div>
          <div className="max-h-80 overflow-y-auto p-1.5 scrollbar-thin">
            {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t('layout.noResults', { q })}</p>}
            {results.map((i, idx) => (
              <button key={i.to} onMouseEnter={() => setActive(idx)} onClick={() => go(i)}
                className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm', idx === active && 'bg-accent')}>
                <i.icon className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">{i.name}</span>
                <span className="text-[11px] text-muted-foreground">{i.sectionName}</span>
                {idx === active && <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground" />}
              </button>
            ))}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
