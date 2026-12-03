import { useTranslation } from 'react-i18next'
import { Check, Languages } from 'lucide-react'
import { LANGUAGES } from '@/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown'

/** Globe button with English / हिंदी / मराठी. `variant="inline"` renders segmented buttons instead. */
export default function LanguageSwitcher({ variant = 'menu', className }) {
  const { t, i18n } = useTranslation()
  const current = LANGUAGES.find((l) => l.code === i18n.language) || LANGUAGES[0]

  if (variant === 'inline') {
    return (
      <div className={cn('inline-flex rounded-lg border bg-muted/50 p-0.5', className)} role="radiogroup" aria-label={t('language.label')}>
        {LANGUAGES.map((l) => (
          <button key={l.code} type="button" role="radio" aria-checked={l.code === current.code} onClick={() => i18n.changeLanguage(l.code)}
            className={cn('rounded-md px-3 py-1 text-[13px] font-medium text-muted-foreground transition', l.code === current.code && 'bg-card text-foreground shadow-sm')}>
            {l.label}
          </button>
        ))}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className={cn('h-9 gap-1.5 px-2.5 text-[13px]', className)} aria-label={t('language.label')}>
          <Languages />{current.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuLabel>{t('language.label')}</DropdownMenuLabel>
        {LANGUAGES.map((l) => (
          <DropdownMenuItem key={l.code} onSelect={() => i18n.changeLanguage(l.code)}>
            <span className="flex-1">{l.label}</span>
            {l.code === current.code && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
