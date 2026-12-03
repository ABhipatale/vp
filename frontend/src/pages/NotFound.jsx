import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-grid p-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-card shadow-sm"><Compass className="h-6 w-6 text-primary" /></div>
      <div>
        <h1 className="text-2xl font-semibold">{t('notFound.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('notFound.text')}</p>
      </div>
      <Button asChild><Link to="/">{t('notFound.home')}</Link></Button>
    </div>
  )
}
