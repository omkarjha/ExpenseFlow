import { Link } from 'react-router-dom'
import ExpenseStatusBadge from './ExpenseStatusBadge'
import { expenseCategoryName, formatExpenseAmount, formatExpenseDate } from '../expensePresentation'
import { workspacePath } from '@/app/navigation'

const fullColumns = [
  { key: 'title', label: 'Expense' },
  { key: 'category', label: 'Category' },
  { key: 'merchant', label: 'Merchant' },
  { key: 'amount', label: 'Amount' },
  { key: 'expenseDate', label: 'Expense date' },
  { key: 'status', label: 'Status' },
  { key: 'updatedAt', label: 'Last updated' },
]

const recentColumns = fullColumns.filter(({ key }) => ['title', 'category', 'amount', 'expenseDate', 'status'].includes(key))

function expenseDetailPath(id) {
  return workspacePath('EMPLOYEE', `my-expenses/${encodeURIComponent(id)}`)
}

export default function ExpenseTable({ expenses = [], compact = false, caption = 'Expenses' }) {
  const columns = compact ? recentColumns : fullColumns

  return (
    <div className="expense-table-scroll" role="region" aria-label={`${caption} table`} tabIndex={0}>
      <table className="expense-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>{columns.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}</tr>
        </thead>
        <tbody>
          {expenses.map((expense) => {
            const id = expense.id ?? expense._id
            return (
              <tr key={id}>
                {columns.map(({ key }) => (
                  <td key={key}>
                    {key === 'title' && <Link className="expense-table__title" to={expenseDetailPath(id)}>{expense.title}</Link>}
                    {key === 'category' && expenseCategoryName(expense.category)}
                    {key === 'merchant' && (expense.merchant || '—')}
                    {key === 'amount' && <span className="expense-table__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</span>}
                    {key === 'expenseDate' && formatExpenseDate(expense.expenseDate)}
                    {key === 'status' && <ExpenseStatusBadge status={expense.status} />}
                    {key === 'updatedAt' && formatExpenseDate(expense.updatedAt)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
