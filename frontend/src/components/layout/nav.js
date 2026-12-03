// `label` and `section` are i18n keys: t(`nav.${label}`), t(`nav.sections.${section}`)
import {
  Ellipsis, BarChart3, Building2, CalendarCheck2, ClipboardCheck, CreditCard, FileText, Gauge, HandCoins, Landmark, LayoutDashboard,
  MapPinned, Receipt, ScrollText, Settings, Users, Wallet, Package,
} from 'lucide-react'

export const NAV = {
  super_admin: [
    { section: 'Platform', items: [
      { to: '/platform', label: 'overview', icon: Gauge, end: true },
      { to: '/platform/companies', label: 'companies', icon: Building2 },
      { to: '/platform/subscriptions', label: 'subscriptions', icon: CreditCard },
      { to: '/platform/plans', label: 'plans', icon: Package },
    ] },
    { section: 'System', items: [
      { to: '/platform/audit-logs', label: 'auditLogs', icon: ScrollText },
      { to: '/platform/settings', label: 'settings', icon: Settings },
    ] },
  ],
  company_admin: [
    { section: 'Overview', items: [
      { to: '/dashboard', label: 'dashboard', icon: LayoutDashboard, end: true },
    ] },
    { section: 'Workforce', items: [
      { to: '/employees', label: 'employees', icon: Users },
      { to: '/sites', label: 'sites', icon: MapPinned },
      { to: '/attendance', label: 'attendance', icon: CalendarCheck2 },
      { to: '/approvals', label: 'approvals', icon: ClipboardCheck, badge: 'approvals' },
    ] },
    { section: 'Finance', items: [
      { to: '/payroll', label: 'payroll', icon: Wallet },
      { to: '/advances', label: 'advances', icon: HandCoins },
      { to: '/expenses', label: 'expenses', icon: Receipt },
      { to: '/client-payments', label: 'clientPayments', icon: Landmark },
    ] },
    { section: 'Insights', items: [
      { to: '/reports', label: 'reports', icon: BarChart3 },
      { to: '/settings', label: 'settings', icon: Settings },
    ] },
  ],
}

export const EMPLOYEE_NAV = [
  { to: '/app', label: 'home', icon: Gauge, end: true },
  { to: '/app/attendance', label: 'history', icon: CalendarCheck2 },
  { to: '/app/salary', label: 'salary', icon: Wallet },
  { to: '/app/requests', label: 'requests', icon: FileText },
  { to: '/app/profile', label: 'profile', icon: Users },
]

// Phone bottom bar: the 4 most-used pages + a "More" tab that opens the full menu
export const MOBILE_TABS = {
  company_admin: ['/dashboard', '/attendance', '/payroll', '/employees'],
  super_admin: ['/platform', '/platform/companies', '/platform/subscriptions', '/platform/plans'],
}
export { Ellipsis }
