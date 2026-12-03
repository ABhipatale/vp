import { useBranding } from '@/context/BrandingContext'
import { cn } from '@/lib/utils'

/**
 * Application logo. Uses the Super Admin's uploaded logo when set (Settings → Branding),
 * otherwise the default Workforce360 mark. `src` overrides it (e.g. a company logo).
 */
export default function Logo({ className, compact, src, name }) {
  const { branding } = useBranding()
  const logo = src || branding.logo_url
  const title = name || branding.platform_name || 'Workforce360'
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      {logo
        ? <img src={logo} alt={title} className="h-8 w-8 shrink-0 rounded-[8px] bg-white object-contain p-0.5 ring-1 ring-black/5" />
        : <img src="/favicon.svg" alt={title} className="h-7 w-7 shrink-0 rounded-[7px]" />}
      {!compact && <p className="truncate text-[15px] font-semibold tracking-[-0.02em]">{title}</p>}
    </div>
  )
}
