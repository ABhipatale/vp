import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '@/i18n'
import { Check, Languages, LogOut, Moon, Sun, UserCog } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { Avatar } from '@/components/ui/misc'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown'

export default function UserMenu({ profilePath = '/account' }) {
  const { t, i18n } = useTranslation()
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const nav = useNavigate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-full outline-none ring-ring focus-visible:ring-2">
        <Avatar name={user?.name} src={user?.avatar_url} className="h-7 w-7" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel className="py-2">
          <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
          <p className="truncate text-xs font-normal">{user?.email}</p>
          <p className="mt-1 text-[11px] font-medium text-primary">{t(`roles.${user?.role}`)}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => nav(profilePath)}><UserCog />{t('layout.accountSecurity')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggle() }}>{theme === 'dark' ? <Sun /> : <Moon />}{theme === 'dark' ? t('theme.light') : t('theme.dark')}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="flex items-center gap-1.5"><Languages className="h-3.5 w-3.5" />{t('language.label')}</DropdownMenuLabel>
        {LANGUAGES.map((l) => (
          <DropdownMenuItem key={l.code} onSelect={(e) => { e.preventDefault(); i18n.changeLanguage(l.code) }}>
            <span className="flex-1">{l.label}</span>{i18n.language === l.code && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={async () => { await logout(); nav('/login') }}><LogOut />{t('layout.signOut')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
