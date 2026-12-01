import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpenses } from '../useExpenses'
import { formatExpenseStatus } from '../expensePresentation'
import ExpenseStatusBadge from '../components/ExpenseStatusBadge'
import ExpenseTable from '../components/ExpenseTable'
import '../employee-expenses.css'

export default function EmployeeOverviewPage() {
  const { fetchExpenses, items, pagination, list } = useExpenses()

  useEffect(() => {
    fetchExpenses({ page: 1, limit: 5 })
  }, [fetchExpenses])

  const statusCounts = items.reduce((counts, expense) => {
    if (expense.status) counts[expense.status] = (counts[expense.status] ?? 0) + 1
    return counts
  }, {})

  return (
    <PageContainer className="employee-expense-page">
      <PageHeader
        eyebrow="Employee workspace"
        title="Your expenses"
        description="Keep track of your expense claims and follow their progress through review and reimbursement."
        actions={(
          <Button asChild>
            <Link to={workspacePath('EMPLOYEE', 'submit-expense')}><Plus aria-hidden="true" />New expense</Link>
          </Button>
        )}
      />

      <section className="employee-expense-summary" aria-labelledby="expense-summary-title">
        <div className="employee-expense-summary__heading">
          <div>
            <h2 id="expense-summary-title">Expense status</h2>
            <p>{pagination ? `${pagination.total} expense${pagination.total === 1 ? '' : 's'} on record` : 'A summary of your expense activity.'}</p>
          </div>
          {pagination && <span className="employee-expense-summary__scope">Based on your 5 most recent expenses</span>}
        </div>
        {list.isLoading && items.length === 0 ? <LoadingState label="Loading expense summary" /> : null}
        {list.error && <ErrorState title="Expense summary unavailable" description={list.error.message} actionHref={workspacePath('EMPLOYEE', 'my-expenses')} actionLabel="Open My Expenses" />}
        {!list.isLoading && !list.error && items.length === 0 && (
          <EmptyState title="No expenses to summarize" description="Your status summary will appear when expenses are available." />
        )}
        {items.length > 0 && (
          <ul className="employee-expense-status-list">
            {Object.entries(statusCounts).map(([status, count]) => (
              <li key={status}>
                <ExpenseStatusBadge status={status} />
                <span className="employee-expense-status-list__count">{count}</span>
                <span className="sr-only">{formatExpenseStatus(status)} expenses in the recent results</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="employee-expense-recent" aria-labelledby="recent-expenses-title">
        <div className="employee-expense-section-heading">
          <div>
            <h2 id="recent-expenses-title">Recent expenses</h2>
            <p>Your latest records, ordered by the expense service.</p>
          </div>
          <Button variant="outline" asChild>
            <Link to={workspacePath('EMPLOYEE', 'my-expenses')}>View all <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>
        {list.isLoading && items.length === 0 ? <LoadingState label="Loading recent expenses" /> : null}
        {list.error ? null : items.length > 0 ? (
          <ExpenseTable expenses={items} compact caption="Five most recent expenses" />
        ) : !list.isLoading ? (
          <div className="employee-expense-empty-surface">
            <EmptyState title="No expenses yet" description="When expense records are available, your recent activity will appear here." />
          </div>
        ) : null}
      </section>
    </PageContainer>
  )
}
