import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/api'

/**
 * Fetch hook with loading / error / refetch.
 *   const { data, loading, error, refetch, setData } = useApi('/company/sites', { params })
 */
export function useApi(url, { params, enabled = true, transform } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState(null)
  const key = JSON.stringify(params || {})
  const reqId = useRef(0)

  const fetcher = useCallback(async ({ silent = false } = {}) => {
    if (!url) return
    const id = ++reqId.current
    if (!silent) setLoading(true)
    setError(null)
    try {
      const res = await api.get(url, { params: JSON.parse(key) })
      if (id === reqId.current) setData(transform ? transform(res.data) : res.data)
    } catch (e) {
      if (id === reqId.current) setError(errorMessage(e))
    } finally {
      if (id === reqId.current) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key])

  useEffect(() => {
    if (enabled) fetcher()
  }, [fetcher, enabled])

  return { data, loading, error, refetch: fetcher, setData }
}

/** Debounced value for search inputs. */
export function useDebounced(value, delay = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}
