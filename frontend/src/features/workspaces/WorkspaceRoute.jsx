import { useOutletContext, useParams } from 'react-router-dom'
import { workspacePath } from '@/app/navigation'
import ErrorState from '@/components/ui/ErrorState'
import PageContainer from '@/components/layout/PageContainer'
import OverviewPage from '@/features/overview/pages/OverviewPage'
import WorkspaceSectionPage from '@/features/workspaces/WorkspaceSectionPage'
import EmployeeOverviewPage from '@/features/expenses/pages/EmployeeOverviewPage'
import MyExpensesPage from '@/features/expenses/pages/MyExpensesPage'
import NewExpensePage from '@/features/expenses/pages/NewExpensePage'
import { ManagerApprovalHistoryPage, ManagerOverviewPage, PendingApprovalsPage, TeamExpensesPage } from '@/features/expenses/pages/ManagerPages'
import { FinanceOverviewPage, FinanceReimbursementsPage } from '@/features/expenses/pages/FinancePages'
import { AdminAllExpensesPage, AdminAuditLogsPage, AdminCategoriesPage, AdminEmployeesPage, AdminOverviewPage, AdminUnavailablePage } from '@/features/admin/pages/AdminPages'
import SettingsPage from '@/features/settings/pages/SettingsPage'

export default function WorkspaceRoute() {
  const { role, currentPage } = useOutletContext()
  const { pageId } = useParams()

  if (pageId === 'settings') return <SettingsPage />

  if (!currentPage) {
    return (
      <PageContainer>
        <ErrorState
          title="Page not found"
          description="This page is not part of the selected workspace navigation."
          actionHref={workspacePath(role)}
          actionLabel="Return to overview"
        />
      </PageContainer>
    )
  }

  if (role === 'employee' && currentPage.id === 'overview') return <EmployeeOverviewPage />
  if (role === 'employee' && currentPage.id === 'my-expenses') return <MyExpensesPage />
  if (role === 'employee' && currentPage.id === 'submit-expense') return <NewExpensePage />
  if (role === 'manager' && currentPage.id === 'overview') return <ManagerOverviewPage />
  if (role === 'manager' && currentPage.id === 'pending-approvals') return <PendingApprovalsPage />
  if (role === 'manager' && currentPage.id === 'team-expenses') return <TeamExpensesPage />
  if (role === 'manager' && currentPage.id === 'approval-history') return <ManagerApprovalHistoryPage />
  if (role === 'finance' && currentPage.id === 'overview') return <FinanceOverviewPage />
  if (role === 'finance' && currentPage.id === 'reimbursements') return <FinanceReimbursementsPage />
  if (role === 'admin' && currentPage.id === 'overview') return <AdminOverviewPage />
  if (role === 'admin' && currentPage.id === 'all-expenses') return <AdminAllExpensesPage />
  if (role === 'admin' && currentPage.id === 'expense-categories') return <AdminCategoriesPage />
  if (role === 'admin' && currentPage.id === 'audit-logs') return <AdminAuditLogsPage />
  if (role === 'admin' && currentPage.id === 'employees') return <AdminEmployeesPage />
  if (role === 'admin') return <AdminUnavailablePage />
  return currentPage.id === 'overview' ? <OverviewPage /> : <WorkspaceSectionPage />
}
