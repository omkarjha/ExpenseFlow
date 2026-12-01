import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpense, useExpenseActions, useExpenses, usePendingApprovals } from '../useExpenses'
import ExpenseStatusBadge from '../components/ExpenseStatusBadge'
import { expenseCategoryName, formatExpenseAmount, formatExpenseDate } from '../expensePresentation'
import '../employee-expenses.css'
import './manager-expenses.css'

const PAGE_SIZE = 20

function Pagination({ page, pagination, loading, onPage }) {
  return <nav className="expense-pagination" aria-label="Expense pages">
    <span>Page {pagination?.page ?? page} of {Math.max(pagination?.pages ?? 1, 1)}</span>
    <div>
      <Button variant="outline" disabled={page <= 1 || loading} onClick={() => onPage(Math.max(1, page - 1))}>Previous</Button>
      <Button variant="outline" disabled={page >= (pagination?.pages ?? 1) || loading} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  </nav>
}

function ManagerExpenseTable({ expenses, caption }) {
  return <div className="expense-table-scroll" role="region" aria-label={`${caption} table`} tabIndex={0}>
    <table className="expense-table manager-expense-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{['Employee', 'Expense', 'Category', 'Amount', 'Expense date', 'Status', ''].map((label, index) => <th key={`${label}-${index}`} scope="col">{label}</th>)}</tr></thead>
      <tbody>{expenses.map((expense) => {
        const id = expense.id ?? expense._id
        return <tr key={id}>
          <td>{expense.employee?.name || 'Employee'}</td>
          <td className="manager-expense-title">{expense.title}</td>
          <td>{expenseCategoryName(expense.category)}</td>
          <td><span className="expense-table__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</span></td>
          <td>{formatExpenseDate(expense.expenseDate)}</td>
          <td><ExpenseStatusBadge status={expense.status} /></td>
          <td><Button variant="outline" size="sm" asChild><Link to={workspacePath('MANAGER', `pending-approvals/${encodeURIComponent(id)}`)}>Review</Link></Button></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function DateFilters({ from, to, onFrom, onTo }) {
  return <section className="expense-list-controls manager-date-filters" aria-label="Filter expenses by date">
    <div className="expense-list-controls__field"><label htmlFor="manager-from">Expense date from</label><input id="manager-from" type="date" value={from} max={to || undefined} onChange={(event) => onFrom(event.target.value)} /></div>
    <div className="expense-list-controls__field"><label htmlFor="manager-to">Expense date to</label><input id="manager-to" type="date" value={to} min={from || undefined} onChange={(event) => onTo(event.target.value)} /></div>
  </section>
}

export function ManagerOverviewPage() {
  const { pendingApprovals, pagination, isLoading, error, fetchPendingApprovals } = usePendingApprovals()
  useEffect(() => { fetchPendingApprovals({ page: 1, limit: 5 }) }, [fetchPendingApprovals])
  return <PageContainer className="employee-expense-page manager-expenses">
    <PageHeader eyebrow="Manager workspace" title="Team review" description="Review expenses assigned to you and keep track of the claims awaiting a decision." actions={<Button asChild><Link to={workspacePath('MANAGER', 'pending-approvals')}>Pending approvals <ArrowRight aria-hidden="true" /></Link></Button>} />
    <section className="manager-overview-summary" aria-labelledby="manager-pending-heading">
      <div><h2 id="manager-pending-heading">Awaiting manager action</h2><p>{pagination ? `${pagination.total} assigned expense${pagination.total === 1 ? '' : 's'} awaiting review` : 'Count reflects assigned submitted and under-review expenses.'}</p></div>
      {pagination && <strong aria-label={`${pagination.total} pending approvals`}>{pagination.total}</strong>}
    </section>
    <section className="employee-expense-recent" aria-labelledby="manager-recent-heading">
      <div className="employee-expense-section-heading"><div><h2 id="manager-recent-heading">Recently submitted</h2><p>Assigned expenses, ordered by the approval queue.</p></div><Button variant="outline" asChild><Link to={workspacePath('MANAGER', 'pending-approvals')}>Open queue</Link></Button></div>
      {isLoading && <LoadingState label="Loading pending approvals" />}
      {error && <ErrorState title="Approval queue unavailable" description={error.message} actionHref={workspacePath('MANAGER', 'pending-approvals')} actionLabel="Open pending approvals" />}
      {!isLoading && !error && pendingApprovals.length > 0 && <ManagerExpenseTable expenses={pendingApprovals} caption="Recently submitted team expenses" />}
      {!isLoading && !error && pendingApprovals.length === 0 && <EmptyState title="No expenses awaiting review" description="Assigned expenses will appear here when employees submit them." />}
    </section>
  </PageContainer>
}

export function PendingApprovalsPage() {
  const [page, setPage] = useState(1)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { pendingApprovals, pagination, isLoading, error, fetchPendingApprovals } = usePendingApprovals()
  useEffect(() => { fetchPendingApprovals({ page, limit: PAGE_SIZE, ...(from ? { from } : {}), ...(to ? { to } : {}) }) }, [fetchPendingApprovals, page, from, to])
  const updateFilter = (setter, value) => { setter(value); setPage(1) }
  return <PageContainer className="employee-expense-page manager-expenses">
    <PageHeader eyebrow="Manager workspace" title="Pending approvals" description="Review expenses assigned to you that are submitted or already under review." />
    <DateFilters from={from} to={to} onFrom={(value) => updateFilter(setFrom, value)} onTo={(value) => updateFilter(setTo, value)} />
    <section aria-label="Pending approval results" aria-busy={isLoading}>
      {isLoading && <LoadingState label="Loading pending approvals" />}
      {error && <div className="expense-page-error" role="alert"><h2>Pending approvals could not be loaded</h2><p>{error.message}</p><Button variant="outline" onClick={() => fetchPendingApprovals({ page, limit: PAGE_SIZE, ...(from ? { from } : {}), ...(to ? { to } : {}) })}>Try again</Button></div>}
      {!isLoading && !error && pendingApprovals.length === 0 && <EmptyState title="No matching approvals" description={from || to ? 'Adjust the date range or clear the filters.' : 'There are no assigned expenses awaiting manager review.'} />}
      {!isLoading && !error && pendingApprovals.length > 0 && <><p className="expense-list-result-count" aria-live="polite">{pagination?.total ?? pendingApprovals.length} pending expense{(pagination?.total ?? pendingApprovals.length) === 1 ? '' : 's'}</p><ManagerExpenseTable expenses={pendingApprovals} caption="Pending approvals" /><Pagination page={page} pagination={pagination} loading={isLoading} onPage={setPage} /></>}
    </section>
  </PageContainer>
}

export function TeamExpensesPage() {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { fetchExpenses, items, pagination, list } = useExpenses()
  useEffect(() => { fetchExpenses({ page, limit: PAGE_SIZE, ...(status ? { status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }) }, [fetchExpenses, page, status, from, to])
  const updateFilter = (setter, value) => { setter(value); setPage(1) }
  return <PageContainer className="employee-expense-page manager-expenses">
    <PageHeader eyebrow="Manager workspace" title="Team expenses" description="Browse expense records assigned to your manager account. Access scope is enforced by the server." />
    <section className="expense-list-controls manager-team-filters" aria-label="Filter team expenses">
      <div className="expense-list-controls__field"><label htmlFor="team-status">Status</label><select id="team-status" value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}><option value="">All statuses</option>{['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED'].map((item) => <option value={item} key={item}>{item.replaceAll('_', ' ')}</option>)}</select></div>
      <DateFilters from={from} to={to} onFrom={(value) => updateFilter(setFrom, value)} onTo={(value) => updateFilter(setTo, value)} />
    </section>
    <section aria-label="Team expense results" aria-busy={list.isLoading}>
      {list.isLoading && <LoadingState label="Loading team expenses" />}
      {list.error && <div className="expense-page-error" role="alert"><h2>Team expenses could not be loaded</h2><p>{list.error.message}</p></div>}
      {!list.isLoading && !list.error && items.length === 0 && <EmptyState title="No team expenses found" description="Assigned employee expenses will appear here when available." />}
      {!list.isLoading && !list.error && items.length > 0 && <><ManagerExpenseTable expenses={items} caption="Team expenses" /><Pagination page={page} pagination={pagination} loading={list.isLoading} onPage={setPage} /></>}
    </section>
  </PageContainer>
}

function ManagerReviewContent({ id }) {
  const { expense, isLoading, error, fetchExpense } = useExpense(id)
  const { startReview, approve, reject, mutations } = useExpenseActions()
  const [reason, setReason] = useState('')
  const actionLoading = ['startReview', 'approve', 'reject'].some((key) => mutations[key]?.isLoading)
  const actionError = ['startReview', 'approve', 'reject'].map((key) => mutations[key]?.error).find(Boolean)
  useEffect(() => { fetchExpense() }, [fetchExpense])
  async function run(action) {
    try { await action(id).unwrap(); await fetchExpense().unwrap() } catch { /* The normalized mutation error is shown below. */ }
  }
  if (isLoading) return <LoadingState label="Loading expense review" />
  if (error || !expense) return <div className="expense-page-error" role="alert"><h2>Expense review unavailable</h2><p>{error?.message || 'This expense could not be found in your assigned scope.'}</p><Button variant="outline" asChild><Link to={workspacePath('MANAGER', 'pending-approvals')}>Back to approvals</Link></Button></div>
  return <article className="expense-detail manager-review-detail" aria-labelledby="review-expense-title">
    <div className="expense-detail__status-line"><ExpenseStatusBadge status={expense.status} /><span>Updated {formatExpenseDate(expense.updatedAt)}</span></div>
    <h2 id="review-expense-title">{expense.title}</h2>
    <p className="expense-detail__description">{expense.description || 'No description provided.'}</p>
    <dl className="expense-detail-grid">
      <div><dt>Employee</dt><dd>{expense.employee?.name || 'Employee information unavailable'}</dd></div>
      <div><dt>Category</dt><dd>{expenseCategoryName(expense.category)}</dd></div>
      <div><dt>Amount</dt><dd className="expense-detail-grid__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</dd></div>
      <div><dt>Expense date</dt><dd>{formatExpenseDate(expense.expenseDate, { dateStyle: 'long' })}</dd></div>
      <div><dt>Merchant</dt><dd>{expense.merchant || '—'}</dd></div>
      <div><dt>Current status</dt><dd><ExpenseStatusBadge status={expense.status} /></dd></div>
      {expense.submittedAt && <div><dt>Submitted</dt><dd>{formatExpenseDate(expense.submittedAt, { dateStyle: 'long' })}</dd></div>}
    </dl>
    {expense.rejectionReason && <section className="expense-detail__rejection"><h3>Previous rejection reason</h3><p>{expense.rejectionReason}</p></section>}
    {actionError && <div className="expense-page-error" role="alert"><h3>Review action failed</h3><p>{actionError.message}</p></div>}
    {expense.status === 'SUBMITTED' && <div className="expense-detail__actions"><Button disabled={actionLoading} onClick={() => void run(startReview)}>{mutations.startReview?.isLoading ? 'Starting review…' : 'Start review'}</Button></div>}
    {expense.status === 'UNDER_REVIEW' && <div className="manager-review-actions">
      <Button disabled={actionLoading} onClick={() => { if (window.confirm('Approve this expense?')) void run((expenseId) => approve(expenseId, {})) }}>{mutations.approve?.isLoading ? 'Approving…' : 'Approve expense'}</Button>
      <form onSubmit={(event) => { event.preventDefault(); if (reason.trim()) void run((expenseId) => reject(expenseId, { comments: reason.trim() })) }}>
        <label htmlFor="manager-rejection-reason">Rejection reason <span>(required, maximum 1,000 characters)</span></label>
        <textarea id="manager-rejection-reason" value={reason} maxLength={1000} required aria-describedby="rejection-length" onChange={(event) => setReason(event.target.value)} />
        <p id="rejection-length" className="manager-review-actions__counter">{reason.length}/1,000 characters</p>
        <Button variant="destructive" type="submit" disabled={actionLoading || !reason.trim()}>{mutations.reject?.isLoading ? 'Rejecting…' : 'Reject expense'}</Button>
      </form>
    </div>}
    {!['SUBMITTED', 'UNDER_REVIEW'].includes(expense.status) && <p className="expense-detail__state-note">No manager decision is available for this expense in its current status.</p>}
    <p className="manager-review-history-note">Approval history is not available through the current API.</p>
  </article>
}

export function ManagerExpenseReviewPage() {
  const { role } = useOutletContext()
  const { expenseId } = useParams()
  if (role !== 'manager') return <Navigate to={workspacePath(role)} replace />
  return <PageContainer className="employee-expense-page manager-expenses">
    <PageHeader eyebrow="Manager workspace" title="Expense review" description="Review the submitted expense details and record an appropriate decision." actions={<Button variant="outline" asChild><Link to={workspacePath('MANAGER', 'pending-approvals')}>Back to approvals</Link></Button>} />
    <ManagerReviewContent id={expenseId} />
  </PageContainer>
}

export function ManagerApprovalHistoryPage() {
  return <PageContainer className="employee-expense-page manager-expenses"><PageHeader eyebrow="Manager workspace" title="Approval history" description="Review past decisions for expenses assigned to you." /><EmptyState title="Approval history is not available yet" description="The current API does not expose authorized approval history. This page will show records when a safe history endpoint is available." /></PageContainer>
}
