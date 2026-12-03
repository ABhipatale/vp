import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, formatDistanceToNow, parseISO } from 'date-fns'
import { dateLocale } from '@/i18n/dateLocale'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

let currency = 'INR'
export const setCurrency = (c) => { currency = c || 'INR' }

export function money(value, { compact = false, decimals } = {}) {
  const n = Number(value || 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    // Whole rupees stay clean (₹750); paise shown only when present (₹187.50)
    minimumFractionDigits: decimals ?? (compact || Number.isInteger(n) || Math.abs(n) >= 1000 ? 0 : 2),
    maximumFractionDigits: decimals ?? (compact ? 1 : Math.abs(n) >= 1000 ? 0 : 2),
  }).format(n)
}

export const num = (v, d = 0) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: d }).format(Number(v || 0))
export const pct = (v, d = 1) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(d)}%`)

const toDate = (v) => (v instanceof Date ? v : typeof v === 'string' ? parseISO(v) : new Date(v))

export function fmtDate(v, pattern = 'dd MMM yyyy') {
  if (!v) return '—'
  try { return format(toDate(v), pattern, { locale: dateLocale() }) } catch { return '—' }
}
export const fmtTime = (v) => (v ? fmtDate(v, 'hh:mm a') : '—')
export const fmtDateTime = (v) => (v ? fmtDate(v, 'dd MMM, hh:mm a') : '—')
export const ago = (v) => { try { return v ? formatDistanceToNow(toDate(v), { addSuffix: true, locale: dateLocale() }) : '—' } catch { return '—' } }

export function minutesToHM(mins) {
  const m = Math.max(0, Math.round(Number(mins || 0)))
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`  // h/m are understood in all supported languages
}

export const titleCase = (s) => (s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

export function today(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return format(d, 'yyyy-MM-dd')
}
export const monthStart = () => format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd')
export const thisMonth = () => format(new Date(), 'yyyy-MM')

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
