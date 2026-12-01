import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { Button } from '@/components/ui/button'
import EmptyState from '@/components/ui/EmptyState'
import ErrorState from '@/components/ui/ErrorState'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useAuthState } from '@/hooks/useAuth'
import { fetchCategories, fetchExpense, fetchExpenses } from '@/features/expenses/expenseSlice'
import { expenseCategoryName, formatExpenseAmount, formatExpenseDate, formatExpenseStatus } from '@/features/expenses/expensePresentation'
import ExpenseStatusBadge from '@/features/expenses/components/ExpenseStatusBadge'
import adminApi from '../adminApi'
import '../admin-pages.css'

const PAGE_SIZE = 20
const EXPENSE_STATUSES = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED']
const unavailableDescriptions = {
  reports: 'No server-side reporting or aggregation API is available. Page-level expense records are not presented as global reports.',
}

function AdminExpenseTable({ expenses, caption = 'All expenses' }) {
  return <div className="expense-table-scroll" role="region" aria-label={`${caption} table`} tabIndex={0}>
    <table className="expense-table admin-expense-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{['Expense', 'Employee', 'Category', 'Amount', 'Expense date', 'Status', 'Created', ''].map((label, index) => <th scope="col" key={`${label}-${index}`}>{label}</th>)}</tr></thead>
      <tbody>{expenses.map((expense) => {
        const id = expense.id ?? expense._id
        return <tr key={id}>
          <td className="admin-expense-title">{expense.title}</td>
          <td>{expense.employee?.name || 'Employee'}</td>
          <td>{expenseCategoryName(expense.category)}</td>
          <td><span className="expense-table__amount">{formatExpenseAmount(expense.amountMinor, expense.currency)}</span></td>
          <td>{formatExpenseDate(expense.expenseDate)}</td>
          <td><ExpenseStatusBadge status={expense.status} /></td>
          <td>{formatExpenseDate(expense.createdAt)}</td>
          <td><Button variant="outline" size="sm" asChild><Link to={workspacePath('ADMIN', `all-expenses/${encodeURIComponent(id)}`)}>View details</Link></Button></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function AuditMetadata({ metadata = {} }) {
  const entries = Object.entries(metadata)
  if (!entries.length) return <span>—</span>
  return <span className="admin-audit-metadata">{entries.map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : String(value)}`).join(' · ')}</span>
}

function AuditTable({ records, caption = 'Audit logs' }) {
  return <div className="expense-table-scroll" role="region" aria-label={`${caption} table`} tabIndex={0}>
    <table className="expense-table admin-audit-table">
      <caption className="sr-only">{caption}</caption>
      <thead><tr><th scope="col">Timestamp</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Entity</th><th scope="col">Entity ID</th><th scope="col">Safe metadata</th></tr></thead>
      <tbody>{records.map((record) => <tr key={record.id}>
        <td>{record.timestamp ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(record.timestamp)) : '—'}</td>
        <td>{record.actor ? `${record.actor.name} · ${record.actor.role}` : 'Actor unavailable'}</td>
        <td>{record.action}</td>
        <td>{record.entityType}</td>
        <td className="admin-audit-id">{record.entityId}</td>
        <td><AuditMetadata metadata={record.metadata} /></td>
      </tr>)}</tbody>
    </table>
  </div>
}

export function AdminOverviewPage() {
  const dispatch = useDispatch()
  const { accessToken } = useAuthState()
  const [recentAudit, setRecentAudit] = useState({ data: [], isLoading: true, error: null })
  const [auditTotal, setAuditTotal] = useState(null)
  const { items, pagination, list } = useAdminExpenseList(dispatch, { page: 1, limit: 5 })

  useEffect(() => {
    let active = true
    adminApi.listAuditLogs({ page: 1, limit: 5 }, accessToken).then((result) => {
      if (active) {
        setRecentAudit({ data: result.data ?? [], isLoading: false, error: null })
        setAuditTotal(result.pagination?.total ?? 0)
      }
    }).catch((error) => {
      if (active) setRecentAudit({ data: [], isLoading: false, error: error?.message || 'Audit data could not be loaded.' })
    })
    return () => { active = false }
  }, [accessToken])

  return <PageContainer className="employee-expense-page admin-pages">
    <PageHeader eyebrow="Admin workspace" title="Operational overview" description="Review expense records and audit activity available through the administrative read APIs." />
    <section className="admin-overview-total" aria-label="Expense record count">
      <div><h2>All expenses</h2><p>Global count from the API pagination metadata across all statuses.</p></div>
      {list.isLoading ? <LoadingState label="Loading expense count" /> : list.error ? <span role="alert">Count unavailable</span> : <strong>{pagination?.total ?? 0}</strong>}
    </section>
    <section className="admin-overview-section" aria-labelledby="admin-recent-expenses">
      <div className="admin-section-heading"><div><h2 id="admin-recent-expenses">Recent expense records</h2><p>Five newest records returned by the expense API.</p></div><Button variant="outline" asChild><Link to={workspacePath('ADMIN', 'all-expenses')}>All expenses</Link></Button></div>
      {list.isLoading && <LoadingState label="Loading recent expenses" />}
      {list.error && <ErrorState title="Expense records unavailable" description={list.error.message} actionHref={workspacePath('ADMIN', 'all-expenses')} actionLabel="Open all expenses" />}
      {!list.isLoading && !list.error && items.length === 0 && <EmptyState title="No expense records" description="Expense records will appear here when they exist." />}
      {!list.isLoading && !list.error && items.length > 0 && <AdminExpenseTable expenses={items} caption="Recent expense records" />}
    </section>
    <section className="admin-overview-section" aria-labelledby="admin-recent-audit">
      <div className="admin-section-heading"><div><h2 id="admin-recent-audit">Recent audit activity</h2><p>{auditTotal === null ? 'Audit records returned by the Admin audit API.' : `${auditTotal} audit record${auditTotal === 1 ? '' : 's'} available in total.`}</p></div><Button variant="outline" asChild><Link to={workspacePath('ADMIN', 'audit-logs')}>Audit logs</Link></Button></div>
      {recentAudit.isLoading && <LoadingState label="Loading audit activity" />}
      {recentAudit.error && <ErrorState title="Audit activity unavailable" description={recentAudit.error} />}
      {!recentAudit.isLoading && !recentAudit.error && recentAudit.data.length === 0 && <EmptyState title="No audit records" description="Audit events will appear here when recorded." />}
      {!recentAudit.isLoading && !recentAudit.error && recentAudit.data.length > 0 && <AuditTable records={recentAudit.data} caption="Recent audit activity" />}
    </section>
  </PageContainer>
}

function useAdminExpenseList(dispatch, query, retryKey = 0) {
  const [state, setState] = useState({ items: [], pagination: null, list: { isLoading: true, error: null } })
  useEffect(() => {
    let active = true
    setState((current) => ({ ...current, list: { isLoading: true, error: null } }))
    dispatch(fetchExpenses(query)).unwrap().then((result) => {
      if (active) setState({ items: result.result?.data ?? [], pagination: result.result?.pagination ?? null, list: { isLoading: false, error: null } })
    }).catch((error) => {
      if (active) setState({ items: [], pagination: null, list: { isLoading: false, error: { message: error?.message || 'Expense records could not be loaded.' } } })
    })
    return () => { active = false }
  }, [dispatch, JSON.stringify(query), retryKey])
  return state
}

export function AdminAllExpensesPage() {
  const dispatch = useDispatch()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const query = { page, limit: PAGE_SIZE, ...(status ? { status } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }
  const state = useAdminExpenseList(dispatch, query, retryKey)
  return <PageContainer className="employee-expense-page admin-pages">
    <PageHeader eyebrow="Admin workspace" title="All expenses" description="Read-only access to all expense records. Administrative access does not include approval or payment actions." />
    <section className="expense-list-controls admin-expense-filters" aria-label="Filter all expenses">
      <div className="expense-list-controls__field"><label htmlFor="admin-expense-status">Status</label><select id="admin-expense-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">All statuses</option>{EXPENSE_STATUSES.map((item) => <option value={item} key={item}>{formatExpenseStatus(item)}</option>)}</select></div>
      <div className="expense-list-controls__field"><label htmlFor="admin-expense-from">Expense date from</label><input id="admin-expense-from" type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1) }} /></div>
      <div className="expense-list-controls__field"><label htmlFor="admin-expense-to">Expense date to</label><input id="admin-expense-to" type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1) }} /></div>
    </section>
    <section aria-label="All expense results" aria-busy={state.list.isLoading}>
      {state.list.isLoading && <LoadingState label="Loading all expenses" />}
      {state.list.error && <div className="expense-page-error" role="alert"><h2>Expenses could not be loaded</h2><p>{state.list.error.message}</p><Button variant="outline" onClick={() => setRetryKey((value) => value + 1)}>Try again</Button></div>}
      {!state.list.isLoading && !state.list.error && state.items.length === 0 && <EmptyState title={status || from || to ? 'No matching expenses' : 'No expense records'} description="Try adjusting the filters or check again when records are available." />}
      {!state.list.isLoading && !state.list.error && state.items.length > 0 && <><p className="expense-list-result-count" aria-live="polite">{state.pagination?.total ?? state.items.length} expense records</p><AdminExpenseTable expenses={state.items} /><nav className="expense-pagination" aria-label="Expense pages"><span>Page {state.pagination?.page ?? page} of {Math.max(state.pagination?.pages ?? 1, 1)}</span><div><Button variant="outline" disabled={page <= 1 || state.list.isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><Button variant="outline" disabled={page >= (state.pagination?.pages ?? 1) || state.list.isLoading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></nav></>}
    </section>
  </PageContainer>
}

export function AdminExpenseDetailsPage() {
  const { role } = useOutletContext()
  const { expenseId } = useParams()
  const dispatch = useDispatch()
  const [state, setState] = useState({ expense: null, isLoading: true, error: null })
  useEffect(() => {
    let active = true
    setState((current) => ({ ...current, isLoading: true, error: null }))
    dispatch(fetchExpense(expenseId)).unwrap().then((expense) => {
      if (active) setState({ expense, isLoading: false, error: null })
    }).catch((error) => {
      if (active) setState({ expense: null, isLoading: false, error: error?.message || 'Expense details could not be loaded.' })
    })
    return () => { active = false }
  }, [dispatch, expenseId])
  if (role !== 'admin') return <Navigate to={workspacePath(role)} replace />
  return <PageContainer className="employee-expense-page admin-pages"><PageHeader eyebrow="Admin workspace" title="Expense details" description="Read-only expense information returned by the authorized API." actions={<Button variant="outline" asChild><Link to={workspacePath('ADMIN', 'all-expenses')}>Back to all expenses</Link></Button>} />
    {state.isLoading && <LoadingState label="Loading expense details" />}
    {state.error && <div className="expense-page-error" role="alert"><h2>Expense details unavailable</h2><p>{state.error}</p></div>}
    {!state.isLoading && !state.error && state.expense && <article className="expense-detail admin-expense-detail" aria-labelledby="admin-expense-title">
      <div className="expense-detail__status-line"><ExpenseStatusBadge status={state.expense.status} /><span>Updated {formatExpenseDate(state.expense.updatedAt)}</span></div>
      <h2 id="admin-expense-title">{state.expense.title}</h2><p className="expense-detail__description">{state.expense.description || 'No description provided.'}</p>
      <dl className="expense-detail-grid">
        <div><dt>Employee</dt><dd>{state.expense.employee?.name || 'Employee information unavailable'}</dd></div>
        <div><dt>Category</dt><dd>{expenseCategoryName(state.expense.category)}</dd></div>
        <div><dt>Amount</dt><dd className="expense-detail-grid__amount">{formatExpenseAmount(state.expense.amountMinor, state.expense.currency)}</dd></div>
        <div><dt>Expense date</dt><dd>{formatExpenseDate(state.expense.expenseDate, { dateStyle: 'long' })}</dd></div>
        <div><dt>Merchant</dt><dd>{state.expense.merchant || '—'}</dd></div>
        <div><dt>Current status</dt><dd><ExpenseStatusBadge status={state.expense.status} /></dd></div>
        {state.expense.submittedAt && <div><dt>Submitted</dt><dd>{formatExpenseDate(state.expense.submittedAt, { dateStyle: 'long' })}</dd></div>}
        {state.expense.paidAt && <div><dt>Paid</dt><dd>{formatExpenseDate(state.expense.paidAt, { dateStyle: 'long' })}</dd></div>}
        {state.expense.paymentReference && <div><dt>Payment reference</dt><dd>{state.expense.paymentReference}</dd></div>}
        <div><dt>Created</dt><dd>{formatExpenseDate(state.expense.createdAt, { dateStyle: 'long' })}</dd></div>
      </dl>
      {state.expense.receipts?.length > 0 && <section className="admin-receipt-list"><h3>Receipt metadata</h3><ul>{state.expense.receipts.map((receipt, index) => <li key={`${receipt.originalName}-${index}`}>{receipt.originalName} · {receipt.mimeType} · {receipt.sizeBytes} bytes</li>)}</ul></section>}
      <p className="admin-readonly-note">Administrative expense access is read-only. Review, approval, and payment actions are not available.</p>
    </article>}
  </PageContainer>
}

export function AdminCategoriesPage() {
  const dispatch = useDispatch()
  const [state, setState] = useState({ items: [], isLoading: true, error: null })
  useEffect(() => {
    let active = true
    dispatch(fetchCategories()).unwrap().then((result) => {
      if (active) setState({ items: result.data ?? [], isLoading: false, error: null })
    }).catch((error) => {
      if (active) setState({ items: [], isLoading: false, error: error?.message || 'Categories could not be loaded.' })
    })
    return () => { active = false }
  }, [dispatch])
  return <PageContainer className="employee-expense-page admin-pages"><PageHeader eyebrow="Admin workspace" title="Expense categories" description="View active categories. Category creation, editing, deactivation, and inactive-category listing are not supported by the current API." />
    {state.isLoading && <LoadingState label="Loading active categories" />}
    {state.error && <ErrorState title="Categories unavailable" description={state.error} />}
    {!state.isLoading && !state.error && state.items.length === 0 && <EmptyState title="No active categories" description="Active categories will appear here when available." />}
    {!state.isLoading && !state.error && state.items.length > 0 && <div className="expense-table-scroll" role="region" aria-label="Active category table" tabIndex={0}><table className="expense-table admin-category-table"><caption className="sr-only">Active expense categories</caption><thead><tr><th scope="col">Name</th><th scope="col">Code</th><th scope="col">Description</th><th scope="col">Status</th></tr></thead><tbody>{state.items.map((category) => <tr key={category.id}><td>{category.name}</td><td>{category.code}</td><td>{category.description || '—'}</td><td>Active</td></tr>)}</tbody></table></div>}
  </PageContainer>
}

export function AdminAuditLogsPage() {
  const { accessToken } = useAuthState()
  const [page, setPage] = useState(1)
  const [entityType, setEntityType] = useState('')
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const [state, setState] = useState({ records: [], pagination: null, isLoading: true, error: null })
  const query = { page, limit: PAGE_SIZE, ...(entityType ? { entityType } : {}), ...(action.trim() ? { action: action.trim() } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }
  useEffect(() => {
    let active = true
    setState((current) => ({ ...current, isLoading: true, error: null }))
    adminApi.listAuditLogs(query, accessToken).then((result) => {
      if (active) setState({ records: result.data ?? [], pagination: result.pagination ?? null, isLoading: false, error: null })
    }).catch((error) => {
      if (active) setState({ records: [], pagination: null, isLoading: false, error: error?.message || 'Audit records could not be loaded.' })
    })
    return () => { active = false }
  }, [accessToken, JSON.stringify(query), retryKey])
  return <PageContainer className="employee-expense-page admin-pages"><PageHeader eyebrow="Admin workspace" title="Audit logs" description="Read-only event records with actor and safe metadata. Audit entries cannot be changed here." />
    <section className="expense-list-controls admin-audit-filters" aria-label="Filter audit logs">
      <div className="expense-list-controls__field"><label htmlFor="audit-entity-type">Entity type</label><select id="audit-entity-type" value={entityType} onChange={(event) => { setEntityType(event.target.value); setPage(1) }}><option value="">All entity types</option>{['User', 'Expense', 'Category', 'Approval'].map((type) => <option key={type} value={type}>{type}</option>)}</select></div>
      <div className="expense-list-controls__field"><label htmlFor="audit-action">Action (exact match)</label><input id="audit-action" value={action} maxLength={100} onChange={(event) => { setAction(event.target.value); setPage(1) }} /></div>
      <div className="expense-list-controls__field"><label htmlFor="audit-from">From</label><input id="audit-from" type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1) }} /></div>
      <div className="expense-list-controls__field"><label htmlFor="audit-to">To</label><input id="audit-to" type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1) }} /></div>
    </section>
    <section aria-label="Audit log results" aria-busy={state.isLoading}>
      {state.isLoading && <LoadingState label="Loading audit logs" />}
      {state.error && <div className="expense-page-error" role="alert"><h2>Audit logs could not be loaded</h2><p>{state.error}</p><Button variant="outline" onClick={() => setRetryKey((value) => value + 1)}>Try again</Button></div>}
      {!state.isLoading && !state.error && state.records.length === 0 && <EmptyState title="No audit records found" description="Audit events matching these filters will appear here when available." />}
      {!state.isLoading && !state.error && state.records.length > 0 && <><p className="expense-list-result-count" aria-live="polite">{state.pagination?.total ?? state.records.length} audit records</p><AuditTable records={state.records} /><nav className="expense-pagination" aria-label="Audit log pages"><span>Page {state.pagination?.page ?? page} of {Math.max(state.pagination?.pages ?? 1, 1)}</span><div><Button variant="outline" disabled={page <= 1 || state.isLoading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</Button><Button variant="outline" disabled={page >= (state.pagination?.pages ?? 1) || state.isLoading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></nav></>}
    </section>
  </PageContainer>
}

export function AdminUnavailablePage() {
  const { roleConfig, currentPage } = useOutletContext()
  const description = unavailableDescriptions[currentPage.id]
  return <PageContainer><PageHeader eyebrow={roleConfig.workspaceName} title={currentPage.label} description="This administrative capability is not connected to a supported backend operation." /><EmptyState title="This feature is unavailable" description={description} /></PageContainer>
}

const emptyUserForm = {
  name: '', email: '', employeeId: '', role: 'EMPLOYEE', password: '',
  department: '', designation: '', managerId: '',
}

function getCreateUserError(error) {
  if (error?.code === 'EMAIL_ALREADY_EXISTS' || error?.status === 409) return 'That email address is already registered.'
  if (error?.code === 'INVALID_MANAGER') return 'Choose an active Manager account for this employee.'
  if (error?.status === 401) return 'Your session has expired. Sign in again to continue.'
  if (error?.status === 403) return 'Only an Admin can create accounts.'
  if (error?.code === 'NETWORK_ERROR') return 'ExpenseFlow could not be reached. Check your connection and try again.'
  return 'The account could not be created. Check the entered details and try again.'
}

export function AdminEmployeesPage() {
  const { accessToken } = useAuthState()
  const [form, setForm] = useState(emptyUserForm)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [createdUser, setCreatedUser] = useState(null)
  const submitLock = useRef(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitLock.current || isSubmitting) return
    submitLock.current = true
    setIsSubmitting(true)
    setError('')
    setCreatedUser(null)
    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      employeeId: form.employeeId.trim(),
      role: form.role,
      password: form.password,
      ...(form.department.trim() ? { department: form.department.trim() } : {}),
      ...(form.designation.trim() ? { designation: form.designation.trim() } : {}),
      ...(form.role === 'EMPLOYEE' && form.managerId.trim() ? { managerId: form.managerId.trim() } : {}),
    }
    try {
      const user = await adminApi.createUser(payload, accessToken)
      setCreatedUser(user)
      setForm(emptyUserForm)
    } catch (requestError) {
      setError(getCreateUserError(requestError))
    } finally {
      submitLock.current = false
      setIsSubmitting(false)
    }
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setError('')
  }

  return (
    <PageContainer className="admin-pages admin-user-page">
      <PageHeader eyebrow="Admin workspace" title="Employees" description="Create an active ExpenseFlow account for an employee, manager, Finance user, or administrator." />
      {error && <p className="admin-user-error" role="alert">{error}</p>}
      {createdUser && <p className="admin-user-success" role="status">Created {createdUser.role} account for {createdUser.email}. The initial password is not shown again.</p>}
      <form className="admin-user-form" onSubmit={handleSubmit}>
        <div className="admin-user-form__grid">
          <div className="admin-user-form__field"><label htmlFor="new-user-name">Full name</label><input id="new-user-name" name="name" autoComplete="name" maxLength={120} required value={form.name} onChange={(event) => updateField('name', event.target.value)} /></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-email">Work email</label><input id="new-user-email" name="email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={(event) => updateField('email', event.target.value)} /></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-employee-id">Employee ID</label><input id="new-user-employee-id" name="employeeId" maxLength={50} required value={form.employeeId} onChange={(event) => updateField('employeeId', event.target.value)} /></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-role">Role</label><select id="new-user-role" name="role" value={form.role} onChange={(event) => updateField('role', event.target.value)}>{['EMPLOYEE', 'MANAGER', 'FINANCE', 'ADMIN'].map((role) => <option key={role} value={role}>{role}</option>)}</select></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-password">Initial password</label><input id="new-user-password" name="password" type="password" autoComplete="new-password" required value={form.password} onChange={(event) => updateField('password', event.target.value)} aria-describedby="new-user-password-help" /><p id="new-user-password-help">Required by the current sign-in policy. Maximum 72 UTF-8 bytes.</p></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-department">Department <span>(optional)</span></label><input id="new-user-department" name="department" maxLength={100} value={form.department} onChange={(event) => updateField('department', event.target.value)} /></div>
          <div className="admin-user-form__field"><label htmlFor="new-user-designation">Designation <span>(optional)</span></label><input id="new-user-designation" name="designation" maxLength={100} value={form.designation} onChange={(event) => updateField('designation', event.target.value)} /></div>
          {form.role === 'EMPLOYEE' && <div className="admin-user-form__field"><label htmlFor="new-user-manager-id">Manager account ID <span>(optional)</span></label><input id="new-user-manager-id" name="managerId" inputMode="text" value={form.managerId} onChange={(event) => updateField('managerId', event.target.value)} aria-describedby="new-user-manager-help" /><p id="new-user-manager-help">Enter the ID of an active Manager account, if available.</p></div>}
        </div>
        <p className="admin-user-form__note">Accounts are active immediately. Share the initial password with the user through an approved secure channel.</p>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account…' : 'Create account'}</Button>
      </form>
    </PageContainer>
  )
}
