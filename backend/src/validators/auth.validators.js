import { z } from 'zod'
import { USER_ROLES } from '../models/constants.js'

export const loginBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be no more than 72 UTF-8 bytes.',
  }),
}).strict()

export const refreshBodySchema = z.preprocess((value) => value ?? {}, z.object({}).strict())

export const forgotPasswordBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
}).strict()

export const resetPasswordBodySchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i),
  newPassword: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be no more than 72 UTF-8 bytes.',
  }),
}).strict()

export const registerBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be no more than 72 UTF-8 bytes.',
  }),
  role: z.enum(USER_ROLES),
  assignedManager: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict().superRefine((value, context) => {
  if (value.assignedManager && value.role !== 'EMPLOYEE') {
    context.addIssue({ code: 'custom', path: ['assignedManager'], message: 'Only employees can be assigned a manager.' })
  }
})
