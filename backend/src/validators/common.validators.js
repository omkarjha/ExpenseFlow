import { z } from 'zod'

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Expected a valid ObjectId.')

export const objectIdParamsSchema = z.object({ id: objectIdSchema })
