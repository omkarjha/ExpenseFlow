import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import PageContainer from '@/components/layout/PageContainer'
import PageHeader from '@/components/layout/PageHeader'
import { workspacePath } from '@/app/navigation'
import { useExpenses } from '../useExpenses'
import ExpenseForm from '../components/ExpenseForm'

export default function NewExpensePage() {
  const navigate = useNavigate()
  const { createExpense, fetchCategories, categories, mutations } = useExpenses()

  useEffect(() => { fetchCategories() }, [fetchCategories])

  async function save(data) {
    const created = await createExpense(data).unwrap()
    navigate(workspacePath('EMPLOYEE', `my-expenses/${encodeURIComponent(created.id ?? created._id)}`), { replace: true })
  }

  return (
    <PageContainer className="employee-expense-page">
      <PageHeader eyebrow="Employee workspace" title="New expense" description="Enter the details for your expense. The record will be created as a draft." />
      <ExpenseForm mode="create" categories={categories.items} categoriesLoading={categories.isLoading} categoriesError={categories.error} onRetryCategories={fetchCategories} onSave={save} isSubmitting={Boolean(mutations.create?.isLoading)} />
    </PageContainer>
  )
}
