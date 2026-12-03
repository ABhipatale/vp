import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'
import { EMPLOYEE_NAV } from './nav'
import Logo from './Logo'
import Notifications from './Notifications'
import UserMenu from './UserMenu'
import { OfflineBanner } from './AppShell'
import InstallBanner from './InstallBanner'

/** Mobile-first shell for employees with a bottom tab bar. */
export default function EmployeeShell() {
  const { t } = useTranslation()
  const { user } = useAuth()
  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <OfflineBanner />
      <header className="sticky top-0 z-20 border-b border-white/10 bg-sidebar text-white">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-3 px-4 [&_button]:text-white/90 [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
          <Logo compact src={user?.company?.logo_url} name={user?.company?.name} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-semibold">{user?.company?.name}</p>
            <p className="truncate text-[11px] text-white/60">{user?.employee?.employee_code} · {user?.employee?.designation}</p>
          </div>
          <Notifications />
          <UserMenu profilePath="/app/profile" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 pb-28 pt-4">
        <InstallBanner className="mb-4" />
        <Outlet />
      </main>
      <nav className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 border-t">
        <div className="mx-auto grid max-w-xl grid-cols-5 px-2 pt-1.5">
          {EMPLOYEE_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn('flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium text-muted-foreground transition', isActive && 'text-primary')}>
              {({ isActive }) => (
                <>
                  <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition', isActive && 'bg-primary/10')}><Icon className="h-[18px] w-[18px]" /></span>
                  <span className="max-w-full truncate px-0.5">{t(`nav.${label}`)}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
