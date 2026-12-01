import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from '@/components/layout/AppLayout'
import WorkspaceRoute from '@/features/workspaces/WorkspaceRoute'
import LoginPage from '@/features/auth/pages/LoginPage'
import { ForgotPasswordPage, ResetPasswordPage } from '@/features/auth/pages/PasswordRecoveryPages'
import RoleUnavailablePage from '@/features/auth/pages/RoleUnavailablePage'
import ProtectedRoute from '@/components/routing/ProtectedRoute'
import { useAuthState } from '@/hooks/useAuth'
import { workspacePath } from '@/app/navigation'
import EmployeeExpenseDetailsPage from '@/features/expenses/pages/EmployeeExpenseDetailsPage'
import EditDraftExpensePage from '@/features/expenses/pages/EditDraftExpensePage'
import { ManagerExpenseReviewPage } from '@/features/expenses/pages/ManagerPages'
import { FinanceExpenseDetailsPage } from '@/features/expenses/pages/FinancePages'
import { AdminExpenseDetailsPage } from '@/features/admin/pages/AdminPages'

function AuthenticatedWorkspaceRedirect() {
  const { user } = useAuthState()
  const destination = workspacePath(user?.role)
  return destination === '/login'
    ? <Navigate to="/unauthorized" replace />
    : <Navigate to={destination} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/unauthorized" element={<RoleUnavailablePage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/auth/complete" element={<AuthenticatedWorkspaceRedirect />} />
        <Route path="/app/:role" element={<AppLayout />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="my-expenses/:expenseId/edit" element={<EditDraftExpensePage />} />
          <Route path="my-expenses/:expenseId" element={<EmployeeExpenseDetailsPage />} />
          <Route path="pending-approvals/:expenseId" element={<ManagerExpenseReviewPage />} />
          <Route path="team-expenses/:expenseId" element={<ManagerExpenseReviewPage />} />
          <Route path="reimbursements/:expenseId" element={<FinanceExpenseDetailsPage />} />
          <Route path="all-expenses/:expenseId" element={<AdminExpenseDetailsPage />} />
          <Route path=":pageId" element={<WorkspaceRoute />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
