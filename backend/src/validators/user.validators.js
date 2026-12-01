import { z } from 'zod'
import { USER_ROLES } from '../models/constants.js'

export const createUserBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  employeeId: z.string().trim().min(1).max(50),
  role: z.enum(USER_ROLES),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be no more than 72 UTF-8 bytes.',
  }),
  department: z.string().trim().max(100).optional(),
  designation: z.string().trim().max(100).optional(),
  managerId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict().superRefine((value, context) => {
  if (value.managerId && value.role !== 'EMPLOYEE') {
    context.addIssue({ code: 'custom', path: ['managerId'], message: 'Only employees can be assigned a manager.' })
  }
})
