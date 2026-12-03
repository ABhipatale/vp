import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from '@/components/layout/LanguageSwitcher'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart3, Eye, EyeOff, MapPinned, ShieldCheck, Wallet } from 'lucide-react'
import { homeFor, useAuth } from '@/context/AuthContext'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import Logo from '@/components/layout/Logo'

const DEMO = import.meta.env.DEV ? [
  { role: 'super_admin', email: 'superadmin@workforce360.test', password: 'Admin@12345' },
  { role: 'company_admin', email: 'admin@abnexa.test', password: 'Admin@12345' },
  { role: 'employee', email: 'employee@abnexa.test', password: 'Employee@123' },
] : []

const FEATURES = [
  { icon: MapPinned, key: 'f1' },
  { icon: Wallet, key: 'f2' },
  { icon: BarChart3, key: 'f3' },
]

export default function Login() {
  const { t } = useTranslation('auth')
  const { user, login } = useAuth()
  const nav = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to={homeFor(user.role)} replace />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const u = await login(form.email.trim(), form.password)
      nav(homeFor(u.role), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden border-r bg-[#0e1116] p-12 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)', backgroundSize: '48px 48px', maskImage: 'radial-gradient(ellipse at 30% 40%, #000 20%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 30% 40%, #000 20%, transparent 75%)' }} />
        <div className="relative"><Logo className="[&_p]:text-white" /></div>
        <div className="relative mt-auto max-w-lg">
          <p className="mb-5 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-white/70"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />{t('login.badge')}</p>
          <h1 className="text-[40px] font-semibold leading-[1.1] tracking-[-0.03em]">{t('login.headline1')}<br /><span className="text-white/50">{t('login.headline2')}</span></h1>
          <p className="mt-5 text-[15px] leading-relaxed text-white/55">{t('login.intro')}</p>
          <div className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, key }) => (
              <div key={key} className="flex gap-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]"><Icon className="h-4 w-4 text-white/80" /></div>
                <div><p className="text-sm font-medium">{t(`login.${key}t`)}</p><p className="text-[13.5px] text-white/50">{t(`login.${key}d`)}</p></div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative mt-12 text-xs text-white/40">© {new Date().getFullYear()} Workforce360</p>
      </div>

      <div className="relative flex flex-col lg:items-center lg:justify-center lg:p-10">
        {/* Phone: branded navy header, the form card slides over it */}
        <div className="relative overflow-hidden bg-sidebar px-6 pb-16 pt-6 text-white lg:hidden">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-blue-500/25 blur-3xl" />
          <div className="relative flex items-center justify-between">
            <Logo className="[&_p]:text-white" />
            <LanguageSwitcher className="text-white/90 hover:bg-white/10 hover:text-white" />
          </div>
          <p className="relative mt-8 text-[22px] font-semibold leading-tight tracking-[-0.02em]">{t('login.headline1')} <span className="text-white/55">{t('login.headline2')}</span></p>
        </div>
        <div className="absolute right-6 top-6 hidden lg:block"><LanguageSwitcher /></div>
        <div className="relative -mt-8 flex-1 rounded-t-[28px] bg-background px-6 pb-10 pt-8 animate-fade-in lg:mt-0 lg:flex-none lg:rounded-none lg:bg-transparent lg:p-0 lg:w-full lg:max-w-sm">
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">{t('login.title')}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('login.subtitle')}</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label={t('login.email')} htmlFor="email">
              <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('login.emailPh')} className="h-10" />
            </Field>
            <Field label={t('login.password')} htmlFor="password">
              <div className="relative">
                <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" className="h-10 pr-10" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={t('login.showPassword')}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
            </Field>
            {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-[13px] font-medium text-destructive">{error}</div>}
            <Button type="submit" size="lg" className="w-full" loading={loading}>{t('login.submit')} <ArrowRight /></Button>
          </form>

          {DEMO.length > 0 && (
            <div className="mt-8 rounded-xl border border-dashed p-4">
              <p className="mb-3 text-xs font-medium text-muted-foreground">{t('login.demo')}</p>
              <div className="grid grid-cols-3 gap-2">
                {DEMO.map((d) => (
                  <button key={d.email} type="button" onClick={() => setForm({ email: d.email, password: d.password })}
                    className="rounded-md border bg-card px-2 py-1.5 text-[11.5px] font-medium transition hover:bg-accent">{t(`common:roles.${d.role}`)}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
