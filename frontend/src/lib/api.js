import axios from 'axios'
import { toast } from 'sonner'
import i18n from '@/i18n'

const TOKEN_KEY = 'w360-token'

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  set: (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch { /* storage unavailable */ } },
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  config.headers['Accept-Language'] = i18n.language || 'en' // server replies in the same language
  return config
})

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }

api.interceptors.response.use(
  (r) => r,
  (error) => {
    const status = error.response?.status
    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      tokenStore.set(null)
      onUnauthorized()
    } else if (status === 403 && error.response?.data?.code?.startsWith?.('company_')) {
      toast.error(error.response.data.message)
      tokenStore.set(null)
      onUnauthorized()
    }
    return Promise.reject(error)
  },
)

/** Human-readable message from an API error. */
export function errorMessage(error, fallback) {
  if (!error?.response) return navigator.onLine ? i18n.t('common:errors.server') : i18n.t('common:errors.offline')
  const data = error.response.data || {}
  if (data.errors) {
    const first = Object.values(data.errors)[0]
    return Array.isArray(first) ? first[0] : String(first)
  }
  if (error.response.status === 429) return i18n.t('common:errors.tooMany')
  return data.message || fallback || i18n.t('common:errors.generic')
}

/** Field errors map from a 422 response. */
export const fieldErrors = (error) => {
  const errs = error?.response?.data?.errors || {}
  return Object.fromEntries(Object.entries(errs).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]))
}

export async function downloadFile(url, params, filename) {
  const res = await api.get(url, { params, responseType: 'blob' })
  const { downloadBlob } = await import('./utils')
  const cd = res.headers['content-disposition'] || ''
  const match = cd.match(/filename="?([^"]+)"?/)
  downloadBlob(res.data, match?.[1] || filename)
}
