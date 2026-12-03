import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Share, SquarePlus, X } from 'lucide-react'
import { usePwaInstall } from '@/hooks/usePwaInstall'
import { Button } from '@/components/ui/button'

/** Dismissible "install this app" card — one tap on Android/desktop, Add-to-Home-Screen steps on iPhone. */
export default function InstallBanner({ className = '' }) {
  const { t } = useTranslation()
  const { canPrompt, iosHint, dismissedRecently, install, dismiss } = usePwaInstall()
  const [steps, setSteps] = useState(false)

  if ((!canPrompt && !iosHint) || dismissedRecently) return null

  return (
    <div className={`rounded-xl border bg-card p-3.5 shadow-card ${className}`} role="region" aria-label={t('install.title')}>
      <div className="flex items-start gap-3">
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold leading-tight">{t('install.title')}</p>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">{t('install.text')}</p>
          {canPrompt && (
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={install}><Download />{t('install.action')}</Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>{t('install.later')}</Button>
            </div>
          )}
          {iosHint && !steps && (
            <div className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={() => setSteps(true)}>{t('install.howTo')}</Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>{t('install.later')}</Button>
            </div>
          )}
          {iosHint && steps && (
            <ol className="mt-2.5 space-y-1.5 text-[13px]">
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-md border"><Share className="h-3.5 w-3.5" /></span>{t('install.ios1')}</li>
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-md border"><SquarePlus className="h-3.5 w-3.5" /></span>{t('install.ios2')}</li>
              <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-semibold">✓</span>{t('install.ios3')}</li>
            </ol>
          )}
        </div>
        <button onClick={dismiss} className="-m-1 rounded-md p-2 text-muted-foreground hover:bg-accent" aria-label={t('actions.close')}><X className="h-4 w-4" /></button>
      </div>
    </div>
  )
}
