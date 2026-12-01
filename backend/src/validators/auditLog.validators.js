import { z } from 'zod'
import { AUDIT_ENTITY_TYPES } from '../models/constants.js'

const maximumPage = Math.floor(Number.MAX_SAFE_INTEGER / 100)
const queryInteger = (fallback, maximum) => z.preprocess((value) => (
  value === undefined ? fallback : value
), z.coerce.number().int().positive().max(maximum))
const dateFilter = z.string().refine((value) => z.iso.date().safeParse(value).success
  || z.iso.datetime({ offset: true }).safeParse(value).success, {
  message: 'Expected an ISO date or ISO datetime.',
})

export const listAuditLogsQuerySchema = z.object({
  page: queryInteger(1, maximumPage),
  limit: queryInteger(20, 100),
  entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
  action: z.string().trim().min(1).max(100).optional(),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
}).strict().refine((query) => !query.from || !query.to
  || new Date(query.from).getTime() <= new Date(query.to).getTime(), {
  path: ['to'],
  message: '`to` must be on or after `from`.',
})
