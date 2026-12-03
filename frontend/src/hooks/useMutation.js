import { useState } from 'react'
import { toast } from 'sonner'
import { api, errorMessage, fieldErrors } from '@/lib/api'

/**
 * const { run, loading, errors } = useMutation()
 * await run('post', '/company/sites', body, { success: 'Site created' })
 */
export function useMutation() {
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})

  async function run(method, url, body, { success, silent = false, headers } = {}) {
    setLoading(true)
    setErrors({})
    try {
      const res = await api.request({ method, url, data: body, headers })
      if (success) toast.success(typeof success === 'function' ? success(res.data) : success)
      return res.data
    } catch (e) {
      setErrors(fieldErrors(e))
      if (!silent) toast.error(errorMessage(e))
      throw e
    } finally {
      setLoading(false)
    }
  }

  return { run, loading, errors, setErrors }
}
