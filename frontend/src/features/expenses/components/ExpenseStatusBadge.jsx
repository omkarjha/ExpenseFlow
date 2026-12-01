import { Badge } from '@/components/ui/badge'
import { formatExpenseStatus } from '../expensePresentation'

export default function ExpenseStatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase().replaceAll('_', '-')
  return (
    <Badge variant="outline" className={`expense-status expense-status--${normalized || 'unknown'}`}>
      {formatExpenseStatus(status)}
    </Badge>
  )
}
