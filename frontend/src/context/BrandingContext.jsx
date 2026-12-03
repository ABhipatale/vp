import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '@/lib/api'

const KEY = 'w360-branding'
const DEFAULT = { platform_name: 'Workforce360', logo_url: null }
const BrandingContext = createContext({ branding: DEFAULT, setBranding: () => {}, refresh: () => {} })

const cached = () => { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULT } }

/** Application branding (name + logo) set by the Super Admin; cached so the login page renders instantly. */
export function BrandingProvider({ children }) {
  const [branding, setState] = useState(cached)

  const setBranding = useCallback((b) => {
    const next = { ...DEFAULT, ...b }
    setState(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }, [])

  const refresh = useCallback(() => api.get('/branding').then((r) => setBranding(r.data)).catch(() => {}), [setBranding])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { document.title = branding.platform_name || DEFAULT.platform_name }, [branding.platform_name])

  return <BrandingContext.Provider value={{ branding, setBranding, refresh }}>{children}</BrandingContext.Provider>
}

export const useBranding = () => useContext(BrandingContext)
