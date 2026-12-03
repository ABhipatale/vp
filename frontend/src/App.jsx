import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { homeFor, useAuth } from '@/context/AuthContext'
import AppShell from '@/components/layout/AppShell'
import EmployeeShell from '@/components/layout/EmployeeShell'
import { Spinner } from '@/components/ui/misc'
import Login from '@/pages/auth/Login'

const P = (loader) => lazy(loader)
// Shared
const Account = P(() => import('@/pages/Account'))
const NotFound = P(() => import('@/pages/NotFound'))
// Super admin
const PlatformDashboard = P(() => import('@/pages/platform/Dashboard'))
const Companies = P(() => import('@/pages/platform/Companies'))
const CompanyDetail = P(() => import('@/pages/platform/CompanyDetail'))
const Subscriptions = P(() => import('@/pages/platform/Subscriptions'))
const Plans = P(() => import('@/pages/platform/Plans'))
const PlatformAudit = P(() => import('@/pages/platform/AuditLogs'))
const PlatformSettings = P(() => import('@/pages/platform/Settings'))
// Company admin
const Dashboard = P(() => import('@/pages/company/Dashboard'))
const Employees = P(() => import('@/pages/company/Employees'))
const EmployeeDetail = P(() => import('@/pages/company/EmployeeDetail'))
const Sites = P(() => import('@/pages/company/Sites'))
const SiteDetail = P(() => import('@/pages/company/SiteDetail'))
const Attendance = P(() => import('@/pages/company/Attendance'))
const Approvals = P(() => import('@/pages/company/Approvals'))
const Payroll = P(() => import('@/pages/company/Payroll'))
const Advances = P(() => import('@/pages/company/Advances'))
const Expenses = P(() => import('@/pages/company/Expenses'))
const ClientPayments = P(() => import('@/pages/company/ClientPayments'))
const Reports = P(() => import('@/pages/company/Reports'))
const CompanySettings = P(() => import('@/pages/company/Settings'))
// Employee
const EmpHome = P(() => import('@/pages/employee/Home'))
const EmpAttendance = P(() => import('@/pages/employee/Attendance'))
const EmpSalary = P(() => import('@/pages/employee/Salary'))
const EmpRequests = P(() => import('@/pages/employee/Requests'))
const EmpProfile = P(() => import('@/pages/employee/Profile'))

function FullScreenLoader() {
  return <div className="flex min-h-[60vh] items-center justify-center"><Spinner className="h-6 w-6" /></div>
}

function RequireRole({ role, children }) {
  const { user, booting } = useAuth()
  if (booting) return <div className="flex min-h-dvh items-center justify-center"><Spinner className="h-6 w-6" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  return children
}

function HomeRedirect() {
  const { user, booting } = useAuth()
  if (booting) return <FullScreenLoader />
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />
}

export default function App() {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<HomeRedirect />} />

        <Route element={<RequireRole role="super_admin"><AppShell /></RequireRole>}>
          <Route path="/platform" element={<PlatformDashboard />} />
          <Route path="/platform/companies" element={<Companies />} />
          <Route path="/platform/companies/:id" element={<CompanyDetail />} />
          <Route path="/platform/subscriptions" element={<Subscriptions />} />
          <Route path="/platform/plans" element={<Plans />} />
          <Route path="/platform/audit-logs" element={<PlatformAudit />} />
          <Route path="/platform/settings" element={<PlatformSettings />} />
        </Route>

        <Route element={<RequireRole role="company_admin"><AppShell /></RequireRole>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/employees" element={<Employees />} />
          <Route path="/employees/:id" element={<EmployeeDetail />} />
          <Route path="/sites" element={<Sites />} />
          <Route path="/sites/:id" element={<SiteDetail />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/payroll" element={<Payroll />} />
          <Route path="/advances" element={<Advances />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/client-payments" element={<ClientPayments />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<CompanySettings />} />
        </Route>

        <Route element={<RequireRole><AppShell /></RequireRole>}>
          <Route path="/account" element={<Account />} />
        </Route>

        <Route element={<RequireRole role="employee"><EmployeeShell /></RequireRole>}>
          <Route path="/app" element={<EmpHome />} />
          <Route path="/app/attendance" element={<EmpAttendance />} />
          <Route path="/app/salary" element={<EmpSalary />} />
          <Route path="/app/requests" element={<EmpRequests />} />
          <Route path="/app/profile" element={<EmpProfile />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
