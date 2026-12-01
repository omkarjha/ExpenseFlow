import { ClipboardCheck, Settings, Users } from 'lucide-react'

export const overviewContent = {
  manager: {
    description: 'Review approval activity and keep team expenses in view.',
    tableTitle: 'Pending approvals',
    tableDescription: 'Approval requests assigned to this workspace will appear here.',
    columns: [
      { key: 'expense', label: 'Expense' },
      { key: 'employee', label: 'Employee' },
      { key: 'submitted', label: 'Submitted' },
      { key: 'amount', label: 'Amount' },
    ],
    emptyTitle: 'No approval records yet',
    emptyDescription: 'Assigned approval requests will appear here when available.',
    sideIcon: Users,
    sideTitle: 'Team expense activity',
    sideDescription: 'Team expense records will be available here when connected.',
  },
  finance: {
    description: 'Coordinate expense records and reimbursement information for finance operations.',
    tableTitle: 'Finance workspace activity',
    tableDescription: 'Expense and reimbursement records available to finance will appear here.',
    columns: [
      { key: 'expense', label: 'Expense' },
      { key: 'employee', label: 'Employee' },
      { key: 'status', label: 'Status' },
      { key: 'amount', label: 'Amount' },
    ],
    emptyTitle: 'No reimbursement records yet',
    emptyDescription: 'Reimbursement activity will appear here when available.',
    sideIcon: ClipboardCheck,
    sideTitle: 'Financial operations',
    sideDescription: 'Reimbursements, financial reports, categories, and audit information are organized in this workspace.',
  },
  admin: {
    description: 'Manage employee, category, reporting, and system information for ExpenseFlow.',
    tableTitle: 'Administrative activity',
    tableDescription: 'Administrative records and changes will appear here when connected.',
    columns: [
      { key: 'area', label: 'Area' },
      { key: 'change', label: 'Change' },
      { key: 'updated', label: 'Updated' },
      { key: 'status', label: 'Status' },
    ],
    emptyTitle: 'No administrative records yet',
    emptyDescription: 'Employee and system records will appear here when available.',
    sideIcon: Settings,
    sideTitle: 'Workspace administration',
    sideDescription: 'Employee, category, report, and audit sections are organized in the workspace navigation. Account settings are available from the profile menu.',
  },
}
