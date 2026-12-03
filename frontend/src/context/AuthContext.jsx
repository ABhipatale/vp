import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from '@/lib/api'
import { setCurrency } from '@/lib/utils'

const AuthContext = createContext(null)

export const homeFor = (role) => ({ super_admin: '/platform', company_admin: '/dashboard', employee: '/app' }[role] || '/login')

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)

  const applyUser = useCallback((u) => {
    setUser(u)
    setCurrency(u?.company?.currency)
  }, [])

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } catch { /* token may already be invalid */ }
    tokenStore.set(null)
    applyUser(null)
  }, [applyUser])

  useEffect(() => {
    setUnauthorizedHandler(() => applyUser(null))
    if (!tokenStore.get()) { setBooting(false); return }
    api.get('/auth/me')
      .then((r) => applyUser(r.data.user))
      .catch(() => tokenStore.set(null))
      .finally(() => setBooting(false))
  }, [applyUser])

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password, device_name: navigator.userAgent.slice(0, 90) })
    tokenStore.set(res.data.token)
    applyUser(res.data.user)
    return res.data.user
  }, [applyUser])

  const refresh = useCallback(async () => {
    const r = await api.get('/auth/me')
    applyUser(r.data.user)
    return r.data.user
  }, [applyUser])

  const value = useMemo(() => ({ user, booting, login, logout, refresh, setUser: applyUser }), [user, booting, login, logout, refresh, applyUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
