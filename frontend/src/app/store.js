import { configureStore } from '@reduxjs/toolkit'
import { authReducer } from '@/features/auth/authSlice'
import { expenseReducer } from '@/features/expenses/expenseSlice'

export function createAppStore(preloadedState) {
  return configureStore({
    reducer: { auth: authReducer, expenses: expenseReducer },
    preloadedState,
    devTools: false,
  })
}

export const store = createAppStore()
