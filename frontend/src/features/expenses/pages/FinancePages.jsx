import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { fetchExpenses } from '../expenseSlice'
import { useExpense, useExpenseActions, useExpenses } from '../useExpenses'
import ExpenseStatusBadge from '../components/ExpenseStatusBadge'
import { expenseCategoryName, formatExpenseAmount, formatExpenseDate } from '../expensePresentation'
import '../employee-expenses.css'
import './finance-expenses.css'

const PAGE_SIZE = 20

function FinanceExpenseTable({ expenses, caption }) {
  return <div className="expense-table-scroll" role="region" aria-label={`${caption} table`} tabIndex={0}>
    <table className="expense-table finance-expense-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{['Employee', 'Expense', 'Category', 'Amount', 'Expense date', 'Status', ''].map((label, index) => <th key={`${label}-${index}`} scope="col">{label}</th>)}</tr></thead>
      <tbody>{expenses.map((expense) => {
        const id = expense.id ?? expense._id
        return <tr key={id}>
          <td>{expense.employee?.name || 'Employee'}</td>
          <td className="finance-expense-title">{expense.title}</td>
          <td>{expenseCategoryName(expense.category)}</td>
          <td><span className="expense-table__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</span></td>
          <td>{formatExpenseDate(expense.expenseDate)}</td>
          <td><ExpenseStatusBadge status={expense.status} /></td>
          <td><Button variant="outline" size="sm" asChild><Link to={workspacePath('FINANCE', `reimbursements/${encodeURIComponent(id)}`)}>Payment details</Link></Button></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function FinanceOverviewSection({ title, description, state, status }) {
  return <section className="finance-overview-section" aria-labelledby={`finance-${status}-title`}>
    <div className="finance-overview-section__heading"><div><h2 id={`finance-${status}-title`}>{title}</h2><p>{description}</p></div>
      {!state.loading && !state.error && state.data && <span className="finance-count">{state.data.pagination?.total ?? 0}</span>}
    </div>
    {state.loading && <LoadingState label={`Loading ${title.toLowerCase()}`} />}
    {state.error && <ErrorState title={`${title} unavailable`} description={state.error} />}
    {!state.loading && !state.error && state.data?.data?.length > 0 && <FinanceExpenseTable expenses={state.data.data} caption={title} />}
    {!state.loading && !state.error && state.data?.data?.length === 0 && <EmptyState title={`No ${title.toLowerCase()}`} description="Expenses in this stage will appear here when available." />}
  </section>
}

export function FinanceOverviewPage() {
  const dispatch = useDispatch()
  const [queues, setQueues] = useState({
    APPROVED: { loading: true, error: null, data: null },
    PROCESSING: { loading: true, error: null, data: null },
    PAID: { loading: true, error: null, data: null },
  })

  useEffect(() => {
    let current = true
    const statuses = ['APPROVED', 'PROCESSING', 'PAID']
    Promise.all(statuses.map(async (status) => {
      try {
        const data = await dispatch(fetchExpenses({ page: 1, limit: 5, status })).unwrap()
        return [status, { loading: false, error: null, data: data.result }]
      } catch (error) {
        return [status, { loading: false, error: error?.message || 'Expense data could not be loaded.', data: null }]
      }
    })).then((results) => { if (current) setQueues(Object.fromEntries(results)) })
    return () => { current = false }
  }, [dispatch])

  return <PageContainer className="employee-expense-page finance-expenses">
    <PageHeader eyebrow="Finance workspace" title="Payment operations" description="Track approved expenses through processing and completed reimbursement using current expense records." actions={<Button asChild><Link to={workspacePath('FINANCE', 'reimbursements')}>Open reimbursements <ArrowRight aria-hidden="true" /></Link></Button>} />
    <FinanceOverviewSection status="APPROVED" title="Awaiting processing" description="Approved expenses ready for Finance processing." state={queues.APPROVED} />
    <FinanceOverviewSection status="PROCESSING" title="Awaiting payment" description="Expenses currently being processed for payment." state={queues.PROCESSING} />
    <FinanceOverviewSection status="PAID" title="Paid expenses" description="Paid records ordered by the expense API. The count reflects all matching records." state={queues.PAID} />
  </PageContainer>
}

export function FinanceReimbursementsPage() {
  const [status, setStatus] = useState('APPROVED')
  const [page, setPage] = useState(1)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { fetchExpenses, items, pagination, list } = useExpenses()
  useEffect(() => { fetchExpenses({ page, limit: PAGE_SIZE, status, ...(from ? { from } : {}), ...(to ? { to } : {}) }) }, [fetchExpenses, page, status, from, to])
  const update = (setter, value) => { setter(value); setPage(1) }
  return <PageContainer className="employee-expense-page finance-expenses">
    <PageHeader eyebrow="Finance workspace" title="Reimbursements" description="Work through approved expenses and payments. Queue scope and transitions are enforced by the backend." />
    <section className="expense-list-controls finance-queue-filters" aria-label="Filter reimbursements">
      <div className="expense-list-controls__field"><label htmlFor="finance-status">Payment stage</label><select id="finance-status" value={status} onChange={(event) => update(setStatus, event.target.value)}><option value="APPROVED">Awaiting processing</option><option value="PROCESSING">Awaiting payment</option></select></div>
      <div className="expense-list-controls__field"><label htmlFor="finance-from">Expense date from</label><input id="finance-from" type="date" value={from} max={to || undefined} onChange={(event) => update(setFrom, event.target.value)} /></div>
      <div className="expense-list-controls__field"><label htmlFor="finance-to">Expense date to</label><input id="finance-to" type="date" value={to} min={from || undefined} onChange={(event) => update(setTo, event.target.value)} /></div>
    </section>
    <section aria-label="Reimbursement results" aria-busy={list.isLoading}>
      {list.isLoading && <LoadingState label="Loading reimbursements" />}
      {list.error && <div className="expense-page-error" role="alert"><h2>Reimbursements could not be loaded</h2><p>{list.error.message}</p><Button variant="outline" onClick={() => fetchExpenses({ page, limit: PAGE_SIZE, status, ...(from ? { from } : {}), ...(to ? { to } : {}) })}>Try again</Button></div>}
      {!list.isLoading && !list.error && items.length === 0 && <EmptyState title={from || to ? 'No matching reimbursements' : 'No reimbursements in this stage'} description={from || to ? 'Adjust or clear the expense-date range.' : 'Expenses entering this payment stage will appear here.'} />}
      {!list.isLoading && !list.error && items.length > 0 && <><p className="expense-list-result-count" aria-live="polite">{pagination?.total ?? items.length} matching expense{(pagination?.total ?? items.length) === 1 ? '' : 's'}</p><FinanceExpenseTable expenses={items} caption="Reimbursements" /><nav className="expense-pagination" aria-label="Reimbursement pages"><span>Page {pagination?.page ?? page} of {Math.max(pagination?.pages ?? 1, 1)}</span><div><Button variant="outline" disabled={page <= 1 || list.isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><Button variant="outline" disabled={page >= (pagination?.pages ?? 1) || list.isLoading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></nav></>}
    </section>
  </PageContainer>
}

function FinanceExpenseDetailsContent({ id }) {
  const dispatch = useDispatch()
  const { expense, isLoading, error, fetchExpense } = useExpense(id)
  const { process, markPaid, mutations } = useExpenseActions()
  const [paymentReference, setPaymentReference] = useState('')
  const actionLoading = mutations.process?.isLoading || mutations.markPaid?.isLoading
  const actionError = mutations.process?.error || mutations.markPaid?.error
  useEffect(() => { fetchExpense() }, [fetchExpense])

  async function run(action, nextStatus) {
    try {
      await action().unwrap()
      const refreshed = await fetchExpense().unwrap()
      await dispatch(fetchExpenses({ page: 1, limit: PAGE_SIZE, status: nextStatus })).unwrap()
      return refreshed
    } catch { /* Redux holds the safe API error for the alert below. */ }
  }

  if (isLoading) return <LoadingState label="Loading payment details" />
  if (error || !expense) return <div className="expense-page-error" role="alert"><h2>Payment details unavailable</h2><p>{error?.message || 'This expense could not be found.'}</p><Button variant="outline" asChild><Link to={workspacePath('FINANCE', 'reimbursements')}>Back to reimbursements</Link></Button></div>

  return <article className="expense-detail finance-expense-detail" aria-labelledby="finance-expense-title">
    <div className="expense-detail__status-line"><ExpenseStatusBadge status={expense.status} /><span>Updated {formatExpenseDate(expense.updatedAt)}</span></div>
    <h2 id="finance-expense-title">{expense.title}</h2>
    <p className="expense-detail__description">{expense.description || 'No description provided.'}</p>
    <dl className="expense-detail-grid">
      <div><dt>Employee</dt><dd>{expense.employee?.name || 'Employee information unavailable'}</dd></div>
      <div><dt>Category</dt><dd>{expenseCategoryName(expense.category)}</dd></div>
      <div><dt>Amount</dt><dd className="expense-detail-grid__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</dd></div>
      <div><dt>Expense date</dt><dd>{formatExpenseDate(expense.expenseDate, { dateStyle: 'long' })}</dd></div>
      <div><dt>Merchant</dt><dd>{expense.merchant || '—'}</dd></div>
      <div><dt>Current status</dt><dd><ExpenseStatusBadge status={expense.status} /></dd></div>
      {expense.submittedAt && <div><dt>Submitted</dt><dd>{formatExpenseDate(expense.submittedAt, { dateStyle: 'long' })}</dd></div>}
      {expense.paymentReference && <div><dt>Payment reference</dt><dd>{expense.paymentReference}</dd></div>}
      {expense.paidAt && <div><dt>Paid</dt><dd>{formatExpenseDate(expense.paidAt, { dateStyle: 'long' })}</dd></div>}
      {expense.paidBy && <div><dt>Payment recorded by</dt><dd>Finance user recorded</dd></div>}
    </dl>
    {actionError && <div className="expense-page-error" role="alert"><h3>Payment action failed</h3><p>{actionError.message}</p></div>}
    {expense.status === 'APPROVED' && <form className="finance-payment-action" onSubmit={(event) => { event.preventDefault(); if (window.confirm('Start processing this approved expense?')) void run(() => process(id, { paymentReference: paymentReference.trim() || undefined }), 'PROCESSING') }}>
      <label htmlFor="payment-reference">Payment reference <span>(optional, maximum 100 characters)</span></label>
      <input id="payment-reference" value={paymentReference} maxLength={100} onChange={(event) => setPaymentReference(event.target.value)} />
      <Button disabled={actionLoading} type="submit">{mutations.process?.isLoading ? 'Starting processing…' : 'Start processing'}</Button>
    </form>}
    {expense.status === 'PROCESSING' && <div className="expense-detail__actions"><Button disabled={actionLoading} onClick={() => { if (window.confirm('Mark this expense as paid? The payment date and actor will be recorded by the server.')) void run(() => markPaid(id), 'PAID') }}>{mutations.markPaid?.isLoading ? 'Recording payment…' : 'Mark as paid'}</Button></div>}
    {expense.status === 'PAID' && <p className="expense-detail__state-note" role="status">Payment is complete. No further payment action is available.</p>}
  </article>
}

export function FinanceExpenseDetailsPage() {
  const { role } = useOutletContext()
  const { expenseId } = useParams()
  if (role !== 'finance') return <Navigate to={workspacePath(role)} replace />
  return <PageContainer className="employee-expense-page finance-expenses"><PageHeader eyebrow="Finance workspace" title="Payment details" description="Review available expense information and complete the next Finance payment action." actions={<Button variant="outline" asChild><Link to={workspacePath('FINANCE', 'reimbursements')}>Back to reimbursements</Link></Button>} /><FinanceExpenseDetailsContent id={expenseId} /></PageContainer>
}
