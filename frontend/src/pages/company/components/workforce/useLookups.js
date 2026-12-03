import { useApi } from '@/hooks/useApi'

const EMPTY = { sites: [], employees: [], shifts: [], projects: [], departments: [] }

/** Dropdown data for company pages. */
export function useLookups() {
  const { data, refetch } = useApi('/company/lookups')
  return { ...(data || EMPTY), refetchLookups: refetch }
}

export const ATTENDANCE_STATUSES = ['present', 'late', 'half_day', 'overtime', 'absent', 'on_leave', 'holiday']
export const SITE_STATUSES = ['planning', 'active', 'on_hold', 'completed']
