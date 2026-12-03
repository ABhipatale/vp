import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Briefcase, ChevronDown, KeyRound, Landmark, Languages, LogOut, MapPin, Moon, Phone, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { api, errorMessage } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { cn, fmtDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Avatar, Skeleton, Switch } from '@/components/ui/misc'
import LanguageSwitcher from '@/components/layout/LanguageSwitcher'
import { PasswordForm, ProfileForm } from '@/pages/Account'

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-center gap-3 py-3 text-[13.5px]">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto min-w-0 truncate text-right font-medium">{children || '—'}</span>
    </div>
  )
}

function Section({ icon: Icon, label, open, onToggle, children }) {
  return (
    <>
      <button className="flex min-h-[48px] w-full items-center gap-3 px-4 text-[14px] font-medium" onClick={onToggle} aria-expanded={open}>
        <Icon className="h-4 w-4 text-muted-foreground" /><span className="flex-1 text-left">{label}</span>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="border-t bg-muted/20 p-4">{children}</div>}
    </>
  )
}

export default function Profile() {
  const { t } = useTranslation('employee')
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const nav = useNavigate()
  const { data, loading, refetch } = useApi('/me/profile')
  const [section, setSection] = useState(null)
  const consented = !!data?.location_consent_at

  const setConsent = async (v) => {
    try {
      await api.post('/me/consent', { consent: v })
      toast.success(v ? t('profile.locationOn') : t('profile.locationOff'))
      refetch({ silent: true })
    } catch (e) { toast.error(errorMessage(e)) }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <Card className="flex items-center gap-4 p-4">
        <Avatar name={user?.name} src={user?.avatar_url} className="h-14 w-14 text-base" />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-semibold">{user?.name}</p>
          <p className="truncate text-[12.5px] text-muted-foreground">{[data?.designation, data?.employee_code].filter(Boolean).join(' · ')}</p>
          <p className="truncate text-[12.5px] text-muted-foreground">{user?.email}</p>
        </div>
      </Card>

      <Card className="divide-y px-4">
        {loading && !data ? <Skeleton className="my-3 h-40" /> : (
          <>
            <InfoRow icon={Briefcase} label={t('profile.department')}>{data?.department}</InfoRow>
            <InfoRow icon={Phone} label={t('profile.phone')}>{data?.phone}</InfoRow>
            <InfoRow icon={MapPin} label={t('profile.site')}>{data?.active_assignment?.site?.name}</InfoRow>
            <InfoRow icon={BadgeCheck} label={t('profile.joined')}>{data?.joining_date ? fmtDate(data.joining_date) : null}</InfoRow>
            <InfoRow icon={Landmark} label={t('profile.bank')}>{data?.bank_account_masked}</InfoRow>
          </>
        )}
      </Card>

      <Card className="p-4">
        <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><Languages className="h-4 w-4 text-muted-foreground" />{t('common:language.label')}</p>
        <LanguageSwitcher variant="inline" className="grid w-full grid-cols-3 [&>button]:h-9" />
      </Card>

      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-success"><ShieldCheck className="h-4 w-4" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">{t('profile.locationTitle')}</p>
            <p className="text-[12.5px] text-muted-foreground">{t('profile.locationText')}</p>
          </div>
          <Switch className="mt-1" checked={consented} onCheckedChange={setConsent} aria-label={t('profile.locationTitle')} />
        </div>
      </Card>

      <Card className="divide-y overflow-hidden">
        <Section icon={UserRound} label={t('profile.editProfile')} open={section === 'p'} onToggle={() => setSection(section === 'p' ? null : 'p')}><ProfileForm /></Section>
        <Section icon={KeyRound} label={t('profile.changePassword')} open={section === 'k'} onToggle={() => setSection(section === 'k' ? null : 'k')}><PasswordForm /></Section>
        <button className="flex min-h-[48px] w-full items-center gap-3 px-4 text-[14px] font-medium" onClick={toggle}>
          {theme === 'dark' ? <Sun className="h-4 w-4 text-muted-foreground" /> : <Moon className="h-4 w-4 text-muted-foreground" />}
          <span className="flex-1 text-left">{theme === 'dark' ? t('common:theme.light') : t('common:theme.dark')}</span>
        </button>
      </Card>

      <Button variant="outline" className="h-11 w-full text-destructive hover:text-destructive" onClick={async () => { await logout(); nav('/login') }}><LogOut />{t('common:layout.signOut')}</Button>
    </div>
  )
}
