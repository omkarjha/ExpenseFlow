import { useEffect } from 'react'
import { Link, Navigate, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import LoadingState from '@/components/ui/LoadingState'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpense, useExpenses } from '../useExpenses'
import ExpenseForm from '../components/ExpenseForm'

function EditDraftExpenseContent({ id }) {
  const navigate = useNavigate()
  const { expense, isLoading, error, fetchExpense } = useExpense(id)
  const { updateExpense, mutations } = useExpenses()

  useEffect(() => { fetchExpense() }, [fetchExpense])

  async function save(data) {
    const updated = await updateExpense(id, data).unwrap()
    navigate(workspacePath('EMPLOYEE', `my-expenses/${encodeURIComponent(updated.id ?? updated._id)}`), { replace: true })
  }

  if (isLoading) return <LoadingState label="Loading expense draft" />
  if (error) return <div className="expense-page-error" role="alert"><h2>Draft could not be loaded</h2><p>{error.message}</p></div>
  if (!expense) return <div className="expense-page-error" role="alert"><h2>Draft not found</h2><p>This expense is unavailable or outside your access.</p></div>
  if (expense.status !== 'DRAFT') {
    return (
      <div className="expense-page-error" role="alert">
        <h2>This expense can no longer be edited</h2>
        <p>Only expenses in Draft status can be changed.</p>
        <Button variant="outline" asChild><Link to={workspacePath('EMPLOYEE', `my-expenses/${encodeURIComponent(id)}`)}>View expense</Link></Button>
      </div>
    )
  }

  return <ExpenseForm key={expense.id ?? expense._id} mode="edit" expense={expense} onSave={save} isSubmitting={Boolean(mutations.update?.isLoading)} apiError={mutations.update?.error?.message} />
}

export default function EditDraftExpensePage() {
  const { role } = useOutletContext()
  const { expenseId } = useParams()
  if (role !== 'employee') return <Navigate to={workspacePath(role)} replace />

  return (
    <PageContainer className="employee-expense-page">
      <PageHeader eyebrow="My expenses" title="Edit draft" description="Update the details of this draft expense." />
      <EditDraftExpenseContent id={expenseId} />
    </PageContainer>
  )
}
