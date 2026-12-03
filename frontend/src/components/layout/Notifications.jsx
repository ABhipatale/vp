import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, CheckCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { ago, cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown'

export default function Notifications() {
  const { t } = useTranslation()
  const [data, setData] = useState({ data: [], unread: 0 })

  const load = () => api.get('/notifications').then((r) => setData(r.data)).catch(() => {})
  useEffect(() => {
    load()
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60000)
    return () => clearInterval(t)
  }, [])

  const readAll = async () => {
    await api.post('/notifications/read-all').catch(() => {})
    load()
  }
  const readOne = (n) => !n.read_at && api.post(`/notifications/${n.id}/read`).then(load).catch(() => {})

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t('layout.notifications')}>
          <Bell />
          {data.unread > 0 && (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive ring-2 ring-background" aria-label={`${data.unread} unread`} />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[22rem] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">{t('layout.notifications')} {data.unread > 0 && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">{t('layout.newCount', { count: data.unread })}</span>}</p>
          {data.unread > 0 && <button onClick={readAll} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"><CheckCheck className="h-3.5 w-3.5" />{t('layout.markAllRead')}</button>}
        </div>
        <div className="max-h-96 overflow-y-auto scrollbar-thin">
          {data.data.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t('layout.allCaughtUp')}</p>}
          {data.data.map((n) => (
            <button key={n.id} onClick={() => readOne(n)} className={cn('flex w-full gap-3 border-b px-4 py-3 text-left transition last:border-0 hover:bg-accent/60', !n.read_at && 'bg-primary/[0.04]')}>
              <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-primary')} />
              <span className="min-w-0">
                <span className="block text-[13px] font-medium leading-snug">{n.title}</span>
                {n.body && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{n.body}</span>}
                <span className="mt-1 block text-[11px] text-muted-foreground">{ago(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
