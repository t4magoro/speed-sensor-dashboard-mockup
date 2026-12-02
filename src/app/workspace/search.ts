import { z } from 'zod'

const text = z.string().trim().max(100).optional().catch(undefined)
const date = z.iso.date().optional().catch(undefined)
const numeric = z.preprocess(value => typeof value === 'number' ? String(value) : value,
  z.string().regex(/^\d{1,5}(\.\d{1,2})?$/).optional().catch(undefined))

const searchSchema = z.object({
  point: z.string().regex(/^P0[1-4]$/).optional().catch(undefined),
  period: z.enum(['today', 'all', 'weekly', 'monthly', 'week', 'month']).optional().catch(undefined),
  jam: z.preprocess(value => typeof value === 'number' ? String(value).padStart(2, '0') : value,
    z.string().regex(/^(?:[01]\d|2[0-3])$/).optional().catch(undefined)),
  from: date, to: date, date, anchor: date, min: numeric, max: numeric, page: numeric,
  direction: z.enum(['Menuju', 'Menjauh']).optional().catch(undefined),
  state: z.enum(['Aman', 'Mendekati batas', 'Melebihi batas', 'Berlebihan']).optional().catch(undefined),
  sort: z.enum(['new', 'old', 'speed-high', 'speed-low']).optional().catch(undefined),
  kind: z.enum(['speed', 'wrong']).optional().catch(undefined),
  status: z.enum(['Baru', 'Ditinjau', 'Ditandai', 'Diabaikan']).optional().catch(undefined),
  target: text, akun: text, board: text, phase: text,
}).strip()

export type WorkspaceSearch = Partial<Record<keyof z.output<typeof searchSchema>, string>>
export const validateWorkspaceSearch = (value: Record<string, unknown>): WorkspaceSearch => searchSchema.parse(value)
