import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, UserRound } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useMutation } from '@/hooks/useMutation'
import { fmtDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/misc'
import { PageHeader } from '@/components/ui/page'

export function ProfileForm() {
  const { t } = useTranslation('auth')
  const { user, setUser } = useAuth()
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' })
  const [avatar, setAvatar] = useState(null)
  const m = useMutation()
  const save = async (e) => {
    e.preventDefault()
    const fd = new FormData()
    fd.append('name', form.name)
    if (form.phone) fd.append('phone', form.phone)
    if (avatar) fd.append('avatar', avatar)
    const res = await m.run('post', '/auth/profile', fd, { success: t('account.profileSaved') })
    setUser(res.user)
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-4">
        <Avatar name={user?.name} src={avatar ? URL.createObjectURL(avatar) : user?.avatar_url} className="h-14 w-14 text-base" />
        <div>
          <p className="font-semibold">{user?.name}</p>
          <p className="text-xs text-muted-foreground">{t(`common:roles.${user?.role}`)} · {t('account.lastLogin', { when: user?.last_login_at ? fmtDate(user.last_login_at, 'd MMM, hh:mm a') : '—' })}</p>
          <label className="mt-1 inline-block cursor-pointer text-xs font-medium text-primary hover:underline">
            {t('account.changePhoto')}<input type="file" accept="image/*" className="hidden" onChange={(e) => setAvatar(e.target.files?.[0] || null)} />
          </label>
        </div>
      </div>
      <Field label={t('account.fullName')} error={m.errors.name}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
      <Field label={t('account.email')} hint={t('account.emailHint')}><Input value={user?.email} disabled /></Field>
      <Field label={t('account.phone')} error={m.errors.phone}><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
      <Button type="submit" loading={m.loading}>{t('account.saveProfile')}</Button>
    </form>
  )
}

export function PasswordForm() {
  const { t } = useTranslation('auth')
  const empty = { current_password: '', password: '', password_confirmation: '' }
  const [form, setForm] = useState(empty)
  const m = useMutation()
  const save = async (e) => {
    e.preventDefault()
    await m.run('put', '/auth/password', form, { success: t('account.changed') })
    setForm(empty)
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <Field label={t('account.current')} error={m.errors.current_password}><Input type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} required /></Field>
      <Field label={t('account.new')} error={m.errors.password} hint={t('account.newHint')}><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></Field>
      <Field label={t('account.confirm')}><Input type="password" autoComplete="new-password" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} required /></Field>
      <Button type="submit" loading={m.loading}>{t('account.update')}</Button>
    </form>
  )
}

export default function Account() {
  const { t } = useTranslation('auth')
  return (
    <div className="animate-fade-in">
      <PageHeader title={t('account.title')} description={t('account.description')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><UserRound className="h-4 w-4 text-primary" />{t('account.profile')}</span>}><ProfileForm /></Panel>
        <Panel title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-primary" />{t('account.password')}</span>}><PasswordForm /></Panel>
      </div>
    </div>
  )
}
