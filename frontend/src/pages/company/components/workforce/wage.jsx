import i18n from '@/i18n'
import { money } from '@/lib/utils'

export function wageLabel(salary) {
  if (!salary) return <span className="text-xs text-muted-foreground">{i18n.t('common:common.notSet')}</span>
  return salary.wage_type === 'daily'
    ? <span>{money(salary.daily_rate)}<span className="text-xs text-muted-foreground"> {i18n.t('common:common.perDay')}</span></span>
    : <span>{money(salary.monthly_salary)}<span className="text-xs text-muted-foreground"> {i18n.t('common:common.perMonth')}</span></span>
}
