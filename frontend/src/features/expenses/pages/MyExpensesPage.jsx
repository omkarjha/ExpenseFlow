import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import EmptyState from '@/components/ui/EmptyState'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpenses } from '../useExpenses'
import { EXPENSE_STATUSES, formatExpenseStatus } from '../expensePresentation'
import ExpenseTable from '../components/ExpenseTable'
import '../employee-expenses.css'

const PAGE_SIZE = 20

export default function MyExpensesPage() {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { fetchExpenses, items, pagination, list } = useExpenses()

  useEffect(() => {
    fetchExpenses({
      page,
      limit: PAGE_SIZE,
      ...(status ? { status } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    })
  }, [fetchExpenses, page, status, from, to])

  function updateFilter(setter, value) {
    setter(value)
    setPage(1)
  }

  return (
    <PageContainer className="employee-expense-page">
      <PageHeader
        eyebrow="Employee workspace"
        title="My expenses"
        description="Review your expense records, filter by status or date, and open a record for details."
        actions={(
          <Button asChild>
            <Link to={workspacePath('EMPLOYEE', 'submit-expense')}>New expense</Link>
          </Button>
        )}
      />

      <section className="expense-list-controls" aria-label="Filter expenses">
        <div className="expense-list-controls__field">
          <label htmlFor="expense-status-filter">Status</label>
          <select id="expense-status-filter" value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}>
            <option value="">All statuses</option>
            {EXPENSE_STATUSES.map((value) => <option key={value} value={value}>{formatExpenseStatus(value)}</option>)}
          </select>
        </div>
        <div className="expense-list-controls__field">
          <label htmlFor="expense-from-filter">Expense date from</label>
          <input id="expense-from-filter" type="date" value={from} max={to || undefined} onChange={(event) => updateFilter(setFrom, event.target.value)} />
        </div>
        <div className="expense-list-controls__field">
          <label htmlFor="expense-to-filter">Expense date to</label>
          <input id="expense-to-filter" type="date" value={to} min={from || undefined} onChange={(event) => updateFilter(setTo, event.target.value)} />
        </div>
      </section>

      <section aria-label="Expense results" aria-busy={list.isLoading}>
        {list.isLoading ? <LoadingState label="Loading your expenses" /> : null}
        {!list.isLoading && list.error && (
          <div className="expense-page-error" role="alert">
            <h2>Expenses could not be loaded</h2>
            <p>{list.error.message}</p>
            <Button variant="outline" onClick={() => fetchExpenses({
              page, limit: PAGE_SIZE, ...(status ? { status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}),
            })}>Try again</Button>
          </div>
        )}
        {!list.isLoading && !list.error && items.length === 0 && (
          <div className="employee-expense-empty-surface">
            <EmptyState
              title={status || from || to ? 'No matching expenses' : 'No expenses yet'}
              description={status || from || to ? 'Try changing or clearing the selected filters.' : 'Expense records will appear here when they are available.'}
            />
          </div>
        )}
        {!list.isLoading && !list.error && items.length > 0 && (
          <>
            <p className="expense-list-result-count" aria-live="polite">
              {pagination?.total ?? items.length} expense{(pagination?.total ?? items.length) === 1 ? '' : 's'}
            </p>
            <ExpenseTable expenses={items} caption="My expenses" />
            <nav className="expense-pagination" aria-label="Expense pages">
              <span>Page {pagination?.page ?? page} of {Math.max(pagination?.pages ?? 1, 1)}</span>
              <div>
                <Button variant="outline" disabled={page <= 1 || list.isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
                <Button variant="outline" disabled={page >= (pagination?.pages ?? 1) || list.isLoading} onClick={() => setPage((current) => current + 1)}>Next</Button>
              </div>
            </nav>
          </>
        )}
      </section>
    </PageContainer>
  )
}
