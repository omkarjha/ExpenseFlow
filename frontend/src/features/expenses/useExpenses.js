import { useCallback } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import {
  approveExpense,
  cancelExpense,
  createExpense,
  fetchExpense,
  fetchCategories,
  fetchExpenses,
  fetchPendingApprovals,
  markExpensePaid,
  processExpense,
  rejectExpense,
  returnExpenseToDraft,
  startExpenseReview,
  submitExpense,
  updateExpense,
} from './expenseSlice'

export function useExpenses() {
  const dispatch = useDispatch()
  const expenses = useSelector((state) => state.expenses)

  return {
    ...expenses,
    fetchCategories: useCallback(() => dispatch(fetchCategories()), [dispatch]),
    fetchExpenses: useCallback((filters) => dispatch(fetchExpenses(filters)), [dispatch]),
    createExpense: useCallback((data) => dispatch(createExpense(data)), [dispatch]),
    updateExpense: useCallback((id, data) => dispatch(updateExpense({ id, data })), [dispatch]),
    submitExpense: useCallback((id) => dispatch(submitExpense(id)), [dispatch]),
    returnExpenseToDraft: useCallback((id) => dispatch(returnExpenseToDraft(id)), [dispatch]),
    cancelExpense: useCallback((id, data) => dispatch(cancelExpense({ id, data })), [dispatch]),
  }
}

export function useExpense(id) {
  const dispatch = useDispatch()
  const currentExpense = useSelector((state) => state.expenses.currentExpense)
  const detail = useSelector((state) => state.expenses.detail)
  const load = useCallback(() => dispatch(fetchExpense(id)), [dispatch, id])
  return { expense: currentExpense, ...detail, fetchExpense: load }
}

export function usePendingApprovals() {
  const dispatch = useDispatch()
  const pendingApprovals = useSelector((state) => state.expenses.pendingApprovals)
  const pagination = useSelector((state) => state.expenses.pendingApprovalsPagination)
  const approvals = useSelector((state) => state.expenses.approvals)

  return {
    pendingApprovals,
    pagination,
    ...approvals,
    fetchPendingApprovals: useCallback((params) => dispatch(fetchPendingApprovals(params)), [dispatch]),
  }
}

export function useExpenseActions() {
  const dispatch = useDispatch()
  const mutations = useSelector((state) => state.expenses.mutations)

  return {
    mutations,
    startReview: useCallback((id) => dispatch(startExpenseReview(id)), [dispatch]),
    approve: useCallback((id, data) => dispatch(approveExpense({ id, data })), [dispatch]),
    reject: useCallback((id, data) => dispatch(rejectExpense({ id, data })), [dispatch]),
    process: useCallback((id, data) => dispatch(processExpense({ id, data })), [dispatch]),
    markPaid: useCallback((id) => dispatch(markExpensePaid(id)), [dispatch]),
  }
}
