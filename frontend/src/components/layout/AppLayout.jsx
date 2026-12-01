import { useState } from 'react'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { roleConfigurationForUserRole, workspacePath } from '@/app/navigation'
import { useAuthState } from '@/hooks/useAuth'
import AppHeader from '@/components/layout/AppHeader'
import AppSidebar from '@/components/layout/AppSidebar'
import BrandLogo from '@/components/brand/BrandLogo'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export default function AppLayout() {
  const { role: routeRole = '', pageId, expenseId } = useParams()
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const { user } = useAuthState()
  const roleConfig = roleConfigurationForUserRole(user?.role)

  if (!roleConfig) {
    return <Navigate to="/unauthorized" replace />
  }

  if (routeRole !== roleConfig.id) {
    return <Navigate to={workspacePath(roleConfig.role)} replace />
  }

  const activePageId = expenseId
    ? (roleConfig.id === 'manager' ? 'pending-approvals' : roleConfig.id === 'finance' ? 'reimbursements' : roleConfig.id === 'admin' ? 'all-expenses' : 'my-expenses')
    : (pageId ?? 'overview')
  const currentPage = roleConfig.navigation.find((item) => item.id === activePageId)
  const pageLabel = expenseId ? 'Expense details' : (pageId === 'settings' ? 'Settings' : (currentPage?.label ?? 'Page not found'))

  return (
    <div className="app-shell">
      <div className="app-brand">
        <BrandLogo to={workspacePath(roleConfig.id)} className="brand-logo-link--desktop" />
      </div>

      <AppSidebar roleConfig={roleConfig} />

      <div className="app-main-column">
        <AppHeader
          roleConfig={roleConfig}
          user={user}
          pageLabel={pageLabel}
          onOpenNavigation={() => setMobileNavigationOpen(true)}
        />
        <main id="main-content" className="app-main-content" tabIndex={-1}>
          <Outlet context={{ role: roleConfig.id, roleConfig, currentPage }} />
        </main>
      </div>

      <Dialog open={mobileNavigationOpen} onOpenChange={setMobileNavigationOpen}>
        <DialogContent className="mobile-navigation-dialog" showCloseButton={false}>
          <DialogHeader className="mobile-navigation-dialog__heading">
            <DialogTitle>ExpenseFlow navigation</DialogTitle>
          </DialogHeader>
          <AppSidebar
            roleConfig={roleConfig}
            mobile
            onNavigate={() => setMobileNavigationOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
