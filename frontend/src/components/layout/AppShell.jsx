import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronRight, Menu, Search, WifiOff, X } from 'lucide-react'
import { Ellipsis } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/lib/api'
import { cn, initials, titleCase } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { MOBILE_TABS, NAV } from './nav'
import Logo from './Logo'
import Notifications from './Notifications'
import UserMenu from './UserMenu'
import CommandMenu from './CommandMenu'
import InstallBanner from './InstallBanner'
import LanguageSwitcher from './LanguageSwitcher'

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  if (online) return null
  return (
    <div className="flex items-center justify-center gap-2 bg-warning px-3 py-1.5 text-xs font-medium text-warning-foreground">
      <WifiOff className="h-3.5 w-3.5" /> {t('layout.offline')}
    </div>
  )
}

function Sidebar({ onNavigate, pending, onSearch }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const groups = NAV[user?.role] || []
  const workspace = user?.company?.name || t('layout.platformConsole')
  return (
    <div className="flex h-full flex-col text-sidebar-foreground">
      <div className="flex h-14 items-center px-4"><Logo className="[&_p]:text-white" /></div>

      <div className="px-3">
        <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2">
          {user?.company?.logo_url
            ? <img src={user.company.logo_url} alt="" className="h-7 w-7 shrink-0 rounded-md bg-white object-contain p-0.5" />
            : <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-blue-500 to-indigo-600 text-[11px] font-semibold text-white shadow-sm">{initials(workspace)}</div>}
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[13px] font-semibold text-white">{workspace}</p>
            <p className="truncate text-[11px] text-sidebar-foreground/80">{user?.role === 'super_admin' ? t('roles.super_admin') : t('layout.workspace')}</p>
          </div>
        </div>
        <button onClick={onSearch} className="mt-2 flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[13px] text-sidebar-foreground transition hover:bg-white/[0.07] hover:text-white">
          <Search className="h-3.5 w-3.5" />{t('layout.search')}
          <kbd className="ml-auto rounded border border-white/15 px-1.5 text-[10px] font-medium text-sidebar-foreground/80">⌘K</kbd>
        </button>
      </div>

      <nav className="mt-2 flex-1 space-y-5 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
        {groups.map((g) => (
          <div key={g.section}>
            <p className="mb-1 px-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-sidebar-foreground/50">{t(`nav.sections.${g.section}`)}</p>
            <div className="space-y-px">
              {g.items.map(({ to, label, icon: Icon, end, badge }) => (
                <NavLink key={to} to={to} end={end} onClick={onNavigate}
                  className={({ isActive }) => cn(
                    'group relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] font-medium transition-colors hover:bg-white/[0.06] hover:text-white',
                    isActive && 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] hover:bg-white/[0.09]',
                  )}>
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-blue-400" />}
                      <Icon className={cn('h-4 w-4 shrink-0 text-sidebar-foreground/70 group-hover:text-white', isActive && 'text-blue-300 group-hover:text-blue-300')} />
                      <span className="flex-1 truncate">{t(`nav.${label}`)}</span>
                      {badge && pending > 0 && <span className="min-w-[20px] rounded-full bg-blue-500 px-1.5 py-px text-center text-[10.5px] font-semibold text-white">{pending}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border px-4 py-3">
        <p className="text-[11px] text-sidebar-foreground/60">{t('layout.signedInAs')}</p>
        <p className="truncate text-[12.5px] font-medium text-white/90">{user?.email}</p>
      </div>
    </div>
  )
}

/** Phone-only bottom bar for admins: quick access to the main pages; "More" opens the full menu. */
function MobileTabBar({ onMore, pending }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const wanted = MOBILE_TABS[user?.role] || []
  const items = (NAV[user?.role] || []).flatMap((g) => g.items).filter((i) => wanted.includes(i.to))
    .sort((a, b) => wanted.indexOf(a.to) - wanted.indexOf(b.to))
  return (
    <nav className="glass pb-safe fixed inset-x-0 bottom-0 z-30 border-t lg:hidden" aria-label="Main">
      <div className={cn('mx-auto grid max-w-xl px-1.5 pt-1.5', items.length === 4 ? 'grid-cols-5' : 'grid-cols-4')}>
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => cn('flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 text-[10.5px] font-medium text-muted-foreground transition active:scale-95', isActive && 'text-primary')}>
            {({ isActive }) => (
              <>
                <span className={cn('relative flex h-7 w-12 items-center justify-center rounded-full transition', isActive && 'bg-primary/10')}><Icon className="h-[19px] w-[19px]" /></span>
                <span className="max-w-full truncate px-0.5">{t(`nav.${label}`)}</span>
              </>
            )}
          </NavLink>
        ))}
        <button onClick={onMore} className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 text-[10.5px] font-medium text-muted-foreground transition active:scale-95">
          <span className="relative flex h-7 w-12 items-center justify-center rounded-full"><Ellipsis className="h-[19px] w-[19px]" />
            {pending > 0 && <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-background" />}
          </span>
          <span>{t('layout.more')}</span>
        </button>
      </div>
    </nav>
  )
}

function useBreadcrumb() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { pathname } = useLocation()
  return useMemo(() => {
    if (pathname === '/account') return [t('nav.sections.Account'), t('nav.account')]
    const items = (NAV[user?.role] || []).flatMap((g) => g.items.map((i) => ({ ...i, section: g.section })))
    const match = items.filter((i) => pathname === i.to || (!i.end && pathname.startsWith(i.to + '/'))).sort((a, b) => b.to.length - a.to.length)[0]
    if (!match) return [titleCase(pathname.split('/')[1] || '')]
    const isDetail = pathname !== match.to
    const section = t(`nav.sections.${match.section}`)
    const label = t(`nav.${match.label}`)
    return isDetail ? [section, label, t('nav.details')] : [section, label]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, user, i18n.language])
}

export default function AppShell() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [cmd, setCmd] = useState(false)
  const [pending, setPending] = useState(0)
  const { user } = useAuth()
  const location = useLocation()
  const crumbs = useBreadcrumb()

  useEffect(() => { setOpen(false) }, [location.pathname])
  useEffect(() => {
    if (user?.role !== 'company_admin') return
    api.get('/company/dashboard').then((r) => {
      const p = r.data.pending
      setPending((p?.attendance || 0) + (p?.corrections || 0) + (p?.leaves || 0))
    }).catch(() => {})
  }, [user, location.pathname])

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-sidebar-border bg-sidebar lg:block">
        <Sidebar pending={pending} onSearch={() => setCmd(true)} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-sidebar-border bg-sidebar shadow-elevated animate-fade-in">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3.5 rounded-md p-1.5 text-sidebar-foreground hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
            <Sidebar onNavigate={() => setOpen(false)} pending={pending} onSearch={() => { setOpen(false); setCmd(true) }} />
          </aside>
        </div>
      )}

      <div className="min-w-0 overflow-x-clip lg:pl-60">
        <OfflineBanner />
        <header className="glass sticky top-0 z-20 flex h-14 items-center gap-2 border-b px-4 sm:px-6 lg:px-8">
          <div className="shrink-0 lg:hidden"><Logo compact /></div>
          <nav className="flex min-w-0 items-center gap-1.5 text-[13px]">
            {crumbs.map((c, i) => (
              <span key={i} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/60 sm:block" />}
                <span className={cn('truncate', i === crumbs.length - 1 ? 'font-medium text-foreground' : 'hidden text-muted-foreground sm:inline')}>{c}</span>
              </span>
            ))}
          </nav>
          <div className="flex-1" />
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setCmd(true)} aria-label={t('layout.search')}><Search /></Button>
          <LanguageSwitcher className="hidden sm:inline-flex" />
          <Notifications />
          <UserMenu />
        </header>
        <main className="page-wash relative">
          <div className="mx-auto w-full max-w-[1360px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:py-8 lg:pb-8">
          <InstallBanner className="mb-5 lg:hidden" />
          <Outlet />
          </div>
        </main>
      </div>
      <MobileTabBar onMore={() => setOpen(true)} pending={pending} />
      <CommandMenu open={cmd} onOpenChange={setCmd} />
    </div>
  )
}
