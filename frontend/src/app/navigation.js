import {
  Bell,
  ChartNoAxesCombined,
  ClipboardCheck,
  Clock3,
  LayoutDashboard,
  ReceiptText,
  Tags,
  Users,
  WalletCards,
  ScrollText,
  Send,
} from 'lucide-react'

const employeeNavigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'my-expenses', label: 'My Expenses', icon: ReceiptText },
  { id: 'submit-expense', label: 'Submit Expense', icon: Send },
  { id: 'reimbursements', label: 'Reimbursements', icon: WalletCards },
  { id: 'notifications', label: 'Notifications', icon: Bell },
]

const managerNavigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pending-approvals', label: 'Pending Approvals', icon: ClipboardCheck },
  { id: 'team-expenses', label: 'Team Expenses', icon: Users },
  { id: 'approval-history', label: 'Approval History', icon: Clock3 },
]

const financeNavigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'all-expenses', label: 'All Expenses', icon: ReceiptText },
  { id: 'reimbursements', label: 'Reimbursements', icon: WalletCards },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'reports', label: 'Reports', icon: ChartNoAxesCombined },
  { id: 'expense-categories', label: 'Expense Categories', icon: Tags },
  { id: 'audit-logs', label: 'Audit Logs', icon: ScrollText },
]

const adminNavigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'all-expenses', label: 'All Expenses', icon: ReceiptText },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'expense-categories', label: 'Expense Categories', icon: Tags },
  { id: 'audit-logs', label: 'Audit Logs', icon: ScrollText },
  { id: 'reports', label: 'Reports', icon: ChartNoAxesCombined },
]

export const roleConfigurations = {
  employee: {
    id: 'employee',
    role: 'EMPLOYEE',
    label: 'Employee',
    workspaceName: 'Employee workspace',
    overviewTitle: 'Employee overview',
    description: 'Track expenses and reimbursement information in one place.',
    navigation: employeeNavigation,
  },
  manager: {
    id: 'manager',
    role: 'MANAGER',
    label: 'Manager',
    workspaceName: 'Manager workspace',
    overviewTitle: 'Manager overview',
    description: 'Review assigned claims and follow team expense activity.',
    navigation: managerNavigation,
  },
  finance: {
    id: 'finance',
    role: 'FINANCE',
    label: 'Finance',
    workspaceName: 'Finance workspace',
    overviewTitle: 'Finance overview',
    description: 'Coordinate expense records, reimbursements, and financial operations.',
    navigation: financeNavigation,
  },
  admin: {
    id: 'admin',
    role: 'ADMIN',
    label: 'Admin',
    workspaceName: 'Admin workspace',
    overviewTitle: 'Admin overview',
    description: 'Manage employee, category, reporting, and system information.',
    navigation: adminNavigation,
  },
}

export const roleOptions = Object.values(roleConfigurations)

export function roleConfigurationForUserRole(role) {
  return roleOptions.find((configuration) => configuration.role === role) ?? null
}

export function roleSlugForUserRole(role) {
  return roleConfigurationForUserRole(role)?.id ?? null
}

export function workspacePath(role, page = 'overview') {
  const slug = roleConfigurations[role]?.id ?? roleSlugForUserRole(role)
  return slug ? `/app/${slug}/${page}` : '/login'
}

export function isWorkspacePathForRole(pathname, role) {
  const slug = roleSlugForUserRole(role)
  return Boolean(slug && (pathname === `/app/${slug}` || pathname.startsWith(`/app/${slug}/`)))
}
