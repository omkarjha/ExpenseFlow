import { useEffect } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpense, useExpenses } from '../useExpenses'
import ExpenseStatusBadge from '../components/ExpenseStatusBadge'
import { expenseCategoryName, formatExpenseAmount, formatExpenseDate } from '../expensePresentation'
import '../employee-expenses.css'

function EmployeeExpenseDetailsContent({ id }) {
  const { expense, isLoading, error, fetchExpense } = useExpense(id)
  const { submitExpense, returnExpenseToDraft, cancelExpense, mutations } = useExpenses()

  useEffect(() => {
    fetchExpense()
  }, [fetchExpense])

  if (isLoading) {
    return <div className="expense-detail-message" role="status" aria-live="polite">Loading expense details…</div>
  }

  if (error || !expense) {
    return (
      <div className="expense-page-error" role="alert">
        <h2>Expense details unavailable</h2>
        <p>{error?.message || 'This expense could not be found.'}</p>
        <Button variant="outline" asChild><Link to={workspacePath('EMPLOYEE', 'my-expenses')}>Back to My Expenses</Link></Button>
      </div>
    )
  }

  const paymentDetailsAvailable = expense.paidAt || expense.paymentReference
  const workflowKeys = ['submit', 'returnToDraft', 'cancel']
  const workflowLoading = workflowKeys.some((key) => mutations[key]?.isLoading)
  const workflowError = workflowKeys.map((key) => mutations[key]?.error).find(Boolean)

  async function runAction(action) {
    try {
      await action(id).unwrap()
      await fetchExpense().unwrap()
    } catch {
      // The normalized error is stored in the corresponding Redux mutation state.
    }
  }

  return (
    <article className="expense-detail" aria-labelledby="expense-detail-title">
      <div className="expense-detail__status-line">
        <ExpenseStatusBadge status={expense.status} />
        <span>Updated {formatExpenseDate(expense.updatedAt)}</span>
        {expense.status === 'DRAFT' && <Button variant="outline" asChild><Link to={workspacePath('EMPLOYEE', `my-expenses/${encodeURIComponent(expense.id ?? expense._id)}/edit`)}>Edit draft</Link></Button>}
      </div>
      <h2 id="expense-detail-title">{expense.title}</h2>
      <p className="expense-detail__description">{expense.description || 'No description provided.'}</p>

      {expense.status === 'REJECTED' && <p className="expense-detail__state-note">This expense was rejected. Return it to draft to revise it before submitting again.</p>}
      {expense.status === 'CANCELLED' && <p className="expense-detail__state-note">This expense was cancelled. No further actions are available.</p>}
      {(expense.rejectionReason || expense.latestRejectionReason) && <section className="expense-detail__rejection" aria-labelledby="rejection-reason-title"><h3 id="rejection-reason-title">Rejection reason</h3><p>{expense.rejectionReason || expense.latestRejectionReason}</p></section>}
      {workflowError && <div className="expense-page-error" role="alert"><h3>Expense action failed</h3><p>{workflowError.message}</p></div>}
      <div className="expense-detail__actions">
        {expense.status === 'DRAFT' && <Button disabled={workflowLoading} onClick={() => { if (window.confirm('Submit this expense for manager review?')) void runAction(submitExpense) }}>{mutations.submit?.isLoading ? 'Submitting…' : 'Submit expense'}</Button>}
        {expense.status === 'REJECTED' && <Button disabled={workflowLoading} onClick={() => void runAction(returnExpenseToDraft)}>{mutations.returnToDraft?.isLoading ? 'Returning…' : 'Return to draft'}</Button>}
        {['DRAFT', 'SUBMITTED'].includes(expense.status) && <Button variant="destructive" disabled={workflowLoading} onClick={() => { if (window.confirm('Cancel this expense? This action cannot be undone.')) void runAction(cancelExpense) }}>{mutations.cancel?.isLoading ? 'Cancelling…' : 'Cancel expense'}</Button>}
      </div>

      <dl className="expense-detail-grid">
        <div><dt>Amount</dt><dd className="expense-detail-grid__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</dd></div>
        <div><dt>Category</dt><dd>{expenseCategoryName(expense.category)}</dd></div>
        <div><dt>Merchant</dt><dd>{expense.merchant || '—'}</dd></div>
        <div><dt>Expense date</dt><dd>{formatExpenseDate(expense.expenseDate)}</dd></div>
        <div><dt>Current status</dt><dd><ExpenseStatusBadge status={expense.status} /></dd></div>
        {expense.submittedAt && <div><dt>Submitted</dt><dd>{formatExpenseDate(expense.submittedAt, { dateStyle: 'long' })}</dd></div>}
      </dl>

      {paymentDetailsAvailable && (
        <section className="expense-detail__payment" aria-labelledby="payment-details-title">
          <h3 id="payment-details-title">Reimbursement</h3>
          <dl className="expense-detail-grid">
            {expense.paidAt && <div><dt>Paid</dt><dd>{formatExpenseDate(expense.paidAt, { dateStyle: 'long' })}</dd></div>}
            {expense.paymentReference && <div><dt>Payment reference</dt><dd>{expense.paymentReference}</dd></div>}
          </dl>
        </section>
      )}
    </article>
  )
}

export default function EmployeeExpenseDetailsPage() {
  const { role } = useOutletContext()
  const { expenseId } = useParams()

  if (role !== 'employee') return <Navigate to={workspacePath(role)} replace />

  return (
    <PageContainer className="employee-expense-page">
      <PageHeader
        eyebrow="My expenses"
        title="Expense details"
        description="Review the information currently available for this expense."
        actions={<Button variant="outline" asChild><Link to={workspacePath('EMPLOYEE', 'my-expenses')}>Back to My Expenses</Link></Button>}
      />
      <EmployeeExpenseDetailsContent id={expenseId} />
    </PageContainer>
  )
}
