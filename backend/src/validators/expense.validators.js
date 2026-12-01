import { z } from 'zod'
import { EXPENSE_STATUSES } from '../models/constants.js'
import { isSupportedCurrency } from '../utils/currency.js'
import { objectIdSchema } from './common.validators.js'

const optionalText = (limit) => z.string().trim().max(limit).optional()
const expenseDateSchema = z.string()
  .refine((value) => z.iso.date().safeParse(value).success
    || z.iso.datetime({ offset: true }).safeParse(value).success, {
    message: 'Expected an ISO date or ISO datetime.',
  })
  .refine((value) => new Date(value).getTime() <= Date.now(), {
    message: 'Expense date cannot be in the future.',
  })

export const createExpenseBodySchema = z.object({
  category: objectIdSchema,
  title: z.string().trim().min(1).max(120),
  description: optionalText(2000),
  amountMinor: z.number().int().positive().refine(Number.isSafeInteger, {
    message: 'Amount must be a positive safe integer in minor units.',
  }),
  currency: z.string().trim().toUpperCase().refine(isSupportedCurrency, {
    message: 'Currency must be a supported ISO 4217 currency code.',
  }),
  expenseDate: expenseDateSchema,
  merchant: optionalText(120),
}).strict()

export const updateExpenseBodySchema = z.object({
  category: objectIdSchema.optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: optionalText(2000),
  amountMinor: z.number().int().positive().refine(Number.isSafeInteger, {
    message: 'Amount must be a positive safe integer in minor units.',
  }).optional(),
  currency: z.string().trim().toUpperCase().refine(isSupportedCurrency, {
    message: 'Currency must be a supported ISO 4217 currency code.',
  }).optional(),
  expenseDate: expenseDateSchema.optional(),
  merchant: optionalText(120),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one editable expense field is required.',
})

const queryInteger = (fallback, maximum) => z.preprocess((value) => (
  value === undefined ? fallback : value
), z.coerce.number().int().positive().max(maximum))

const dateFilter = z.string()
  .refine((value) => z.iso.date().safeParse(value).success
    || z.iso.datetime({ offset: true }).safeParse(value).success, {
    message: 'Expected an ISO date or ISO datetime.',
  })

const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / 100)

export const listExpensesQuerySchema = z.object({
  page: queryInteger(1, maxPage),
  limit: queryInteger(20, 100),
  status: z.enum(EXPENSE_STATUSES).optional(),
  categoryId: objectIdSchema.optional(),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
  employeeId: objectIdSchema.optional(),
}).strict().refine((query) => !query.from || !query.to
  || new Date(query.from).getTime() <= new Date(query.to).getTime(), {
  path: ['to'],
  message: '`to` must be on or after `from`.',
})

export const pendingApprovalsQuerySchema = z.object({
  page: queryInteger(1, maxPage),
  limit: queryInteger(20, 100),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
}).strict().refine((query) => !query.from || !query.to
  || new Date(query.from).getTime() <= new Date(query.to).getTime(), {
  path: ['to'],
  message: '`to` must be on or after `from`. ',
})

export const expenseIdParamsSchema = z.object({ id: objectIdSchema }).strict()

export const workflowEmptyBodySchema = z.preprocess((value) => value ?? {}, z.object({}).strict())
export const decisionBodySchema = z.preprocess((value) => value ?? {}, z.object({
  comments: z.string().trim().max(1000).optional(),
}).strict())
export const rejectionBodySchema = z.object({
  comments: z.string().trim().min(1).max(1000),
}).strict()
export const cancellationBodySchema = z.preprocess((value) => value ?? {}, z.object({
  reason: z.string().trim().min(1).max(1000).optional(),
}).strict())
export const processBodySchema = z.preprocess((value) => value ?? {}, z.object({
  paymentReference: z.string().trim().max(100).optional(),
}).strict())
