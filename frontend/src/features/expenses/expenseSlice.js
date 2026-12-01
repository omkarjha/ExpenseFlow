import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import expenseApi from './expenseApi'
import { normalizeApiError } from '@/lib/api/apiError'

function safeError(error) {
  const normalized = normalizeApiError(error)
  return {
    code: normalized.code ?? 'EXPENSE_REQUEST_FAILED',
    message: normalized.message,
    ...(Number.isInteger(normalized.status) ? { status: normalized.status } : {}),
  }
}

function createExpenseThunk(type, apiMethod, needsId = false) {
  return createAsyncThunk(`expenses/${type}`, async (arg, { getState, rejectWithValue }) => {
    try {
      const accessToken = getState().auth?.accessToken
      const id = needsId ? arg?.id : undefined
      const data = needsId ? arg?.data : arg
      return await expenseApi[apiMethod](...(needsId ? [id, data, accessToken] : [data, accessToken]))
    } catch (error) {
      return rejectWithValue(safeError(error))
    }
  })
}

export const fetchExpenses = createAsyncThunk('expenses/fetchList', async (filters = {}, { getState, rejectWithValue }) => {
  try {
    return { result: await expenseApi.listExpenses(filters, getState().auth?.accessToken), filters }
  } catch (error) {
    return rejectWithValue(safeError(error))
  }
})

export const fetchExpense = createAsyncThunk('expenses/fetchOne', async (id, { getState, rejectWithValue }) => {
  try {
    return await expenseApi.getExpense(id, getState().auth?.accessToken)
  } catch (error) {
    return rejectWithValue(safeError(error))
  }
})

export const fetchCategories = createAsyncThunk('expenses/fetchCategories', async (_arg, { getState, rejectWithValue }) => {
  try {
    return await expenseApi.listCategories(getState().auth?.accessToken)
  } catch (error) {
    return rejectWithValue(safeError(error))
  }
})

export const fetchPendingApprovals = createAsyncThunk('expenses/fetchPendingApprovals', async (params = {}, { getState, rejectWithValue }) => {
  try {
    return { result: await expenseApi.listPendingApprovals(params, getState().auth?.accessToken), params }
  } catch (error) {
    return rejectWithValue(safeError(error))
  }
})

export const createExpense = createExpenseThunk('create', 'createExpense')
export const updateExpense = createExpenseThunk('update', 'updateExpense', true)
export const submitExpense = createExpenseThunk('submit', 'submitExpense')
export const returnExpenseToDraft = createExpenseThunk('returnToDraft', 'returnExpenseToDraft')
export const cancelExpense = createExpenseThunk('cancel', 'cancelExpense', true)
export const startExpenseReview = createExpenseThunk('startReview', 'startExpenseReview')
export const approveExpense = createExpenseThunk('approve', 'approveExpense', true)
export const rejectExpense = createExpenseThunk('reject', 'rejectExpense', true)
export const processExpense = createExpenseThunk('process', 'processExpense', true)
export const markExpensePaid = createAsyncThunk('expenses/markPaid', async (id, { getState, rejectWithValue }) => {
  try {
    return await expenseApi.markExpensePaid(id, getState().auth?.accessToken)
  } catch (error) {
    return rejectWithValue(safeError(error))
  }
})

const initialState = {
  items: [],
  currentExpense: null,
  pendingApprovals: [],
  pagination: null,
  pendingApprovalsPagination: null,
  filters: {},
  pendingApprovalParams: {},
  list: { isLoading: false, error: null },
  detail: { isLoading: false, error: null },
  categories: { items: [], isLoading: false, error: null },
  approvals: { isLoading: false, error: null },
  mutations: {},
}

const mutationThunks = [
  createExpense, updateExpense, submitExpense, returnExpenseToDraft, cancelExpense,
  startExpenseReview, approveExpense, rejectExpense, processExpense, markExpensePaid,
]

function expenseFromPayload(payload) {
  return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : null
}

function replaceExpense(state, payload) {
  const expense = expenseFromPayload(payload)
  if (!expense) return
  const id = expense.id ?? expense._id
  if (id && state.items.some((item) => (item.id ?? item._id) === id)) {
    state.items = state.items.map((item) => ((item.id ?? item._id) === id ? expense : item))
  }
  if (!id || (state.currentExpense?.id ?? state.currentExpense?._id) === id) state.currentExpense = expense
  state.pendingApprovals = state.pendingApprovals.filter((item) => (item.id ?? item._id) !== id || ['SUBMITTED', 'UNDER_REVIEW'].includes(expense.status))
}

const expenseSlice = createSlice({
  name: 'expenses',
  initialState,
  reducers: {
    setExpenseFilters(state, action) {
      state.filters = action.payload ?? {}
    },
    clearCurrentExpense(state) {
      state.currentExpense = null
      state.detail.error = null
    },
    clearExpenseErrors(state) {
      state.list.error = null
      state.detail.error = null
      state.approvals.error = null
      state.mutations = Object.fromEntries(Object.entries(state.mutations).map(([key, value]) => [key, { ...value, error: null }]))
    },
  },
  extraReducers(builder) {
    builder
      .addCase(fetchExpenses.pending, (state) => {
        state.list.isLoading = true
        state.list.error = null
        state.items = []
        state.pagination = null
      })
      .addCase(fetchExpenses.fulfilled, (state, action) => {
        state.list.isLoading = false
        state.items = Array.isArray(action.payload.result?.data) ? action.payload.result.data : []
        state.pagination = action.payload.result?.pagination ?? null
        state.filters = action.payload.filters
      })
      .addCase(fetchExpenses.rejected, (state, action) => { state.list.isLoading = false; state.list.error = action.payload ?? safeError(action.error) })
      .addCase(fetchExpense.pending, (state) => { state.detail.isLoading = true; state.detail.error = null; state.currentExpense = null })
      .addCase(fetchExpense.fulfilled, (state, action) => { state.detail.isLoading = false; state.currentExpense = action.payload })
      .addCase(fetchExpense.rejected, (state, action) => { state.detail.isLoading = false; state.detail.error = action.payload ?? safeError(action.error) })
      .addCase(fetchCategories.pending, (state) => { state.categories.isLoading = true; state.categories.error = null })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.categories.isLoading = false
        state.categories.items = Array.isArray(action.payload?.data) ? action.payload.data : []
      })
      .addCase(fetchCategories.rejected, (state, action) => { state.categories.isLoading = false; state.categories.error = action.payload ?? safeError(action.error) })
      .addCase(fetchPendingApprovals.pending, (state) => { state.approvals.isLoading = true; state.approvals.error = null })
      .addCase(fetchPendingApprovals.fulfilled, (state, action) => {
        state.approvals.isLoading = false
        state.pendingApprovals = Array.isArray(action.payload.result?.data) ? action.payload.result.data : []
        state.pendingApprovalsPagination = action.payload.result?.pagination ?? null
        state.pendingApprovalParams = action.payload.params
      })
      .addCase(fetchPendingApprovals.rejected, (state, action) => { state.approvals.isLoading = false; state.approvals.error = action.payload ?? safeError(action.error) })

    mutationThunks.forEach((thunk) => {
      const key = thunk.typePrefix.split('/').at(-1)
      builder
        .addCase(thunk.pending, (state) => { state.mutations[key] = { isLoading: true, error: null } })
        .addCase(thunk.fulfilled, (state, action) => {
          state.mutations[key] = { isLoading: false, error: null }
          if (key === 'create') state.currentExpense = expenseFromPayload(action.payload)
          else replaceExpense(state, action.payload)
        })
        .addCase(thunk.rejected, (state, action) => {
          state.mutations[key] = { isLoading: false, error: action.payload ?? safeError(action.error) }
        })
    })
  },
})

export const { setExpenseFilters, clearCurrentExpense, clearExpenseErrors } = expenseSlice.actions
export const expenseReducer = expenseSlice.reducer
export { initialState as initialExpenseState }
export default expenseReducer
