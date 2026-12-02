import { z } from 'zod'

export const directions = ['Menuju', 'Menjauh', 'Dua arah'] as const
export const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/

function integerInRange(value: string, min: number, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value)
  return value.trim() !== '' && Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
}

function validNumber(value: string) {
  return value.trim() !== '' && Number.isFinite(Number(value))
}

export function boardFormSchema(limit: number) {
  return z.object({
    warning: z.string().trim().min(1, 'Isi pesan pelanggaran.'),
    idle: z.string().trim().min(1, 'Isi pesan siaga.'),
    idleDisplay: z.enum(['limit', 'logo', 'blank']),
    language: z.enum(['id', 'en', 'both']),
    minDisplaySpeed: z.string().refine(value => validNumber(value) && Number(value) >= 0 && Number(value) <= limit, `Masukkan kecepatan minimum 0–${limit} km/j.`),
    showFaces: z.boolean(),
    brightness: z.string().refine(value => integerInRange(value, 0, 100), 'Masukkan bilangan bulat 0–100.'),
    brightnessMode: z.enum(['auto', 'schedule']),
    scheduleMode: z.enum(['always', 'time']),
    scheduleStart: z.string(),
    scheduleEnd: z.string(),
  }).superRefine((value, context) => {
    if (value.scheduleMode !== 'time') return

    if (!clockPattern.test(value.scheduleStart)) {
      context.addIssue({ code: 'custom', path: ['scheduleStart'], message: 'Isi jam mulai (WIB).' })
    }
    if (!clockPattern.test(value.scheduleEnd)) {
      context.addIssue({ code: 'custom', path: ['scheduleEnd'], message: 'Isi jam selesai (WIB).' })
    } else if (value.scheduleStart === value.scheduleEnd) {
      context.addIssue({ code: 'custom', path: ['scheduleEnd'], message: 'Jam selesai harus berbeda dari jam mulai.' })
    }
  })
}

const limitMessage = 'Masukkan batas di atas nol.'
const toleranceMessage = 'Masukkan toleransi minimal nol.'
const validLimit = (value: string) => validNumber(value) && Number(value) > 0
const validTolerance = (value: string) => validNumber(value) && Number(value) >= 0

export const ruleFormSchema = z.object({
  limit: z.string().refine(validLimit, limitMessage),
  tolerance: z.string().refine(validTolerance, toleranceMessage),
  lanes: z.array(z.object({
    limit: z.string().refine(value => value === '' || validLimit(value), limitMessage),
    tolerance: z.string().refine(value => value === '' || validTolerance(value), toleranceMessage),
  })),
  allowed: z.enum(directions),
  captureSpeed: z.boolean(),
  captureWrong: z.boolean(),
}).superRefine((value, context) => {
  const limit = Number(value.limit)
  const tolerance = Number(value.tolerance)
  if (validLimit(value.limit) && validTolerance(value.tolerance) && tolerance >= limit) {
    context.addIssue({ code: 'custom', path: ['tolerance'], message: 'Toleransi harus lebih kecil dari batas.' })
  }
  value.lanes.forEach((lane, index) => {
    if (lane.limit === '' && lane.tolerance === '') return

    const laneLimit = lane.limit || value.limit
    const laneTolerance = lane.tolerance || value.tolerance
    if (validLimit(laneLimit) && validTolerance(laneTolerance) && Number(laneTolerance) >= Number(laneLimit)) {
      context.addIssue({ code: 'custom', path: ['lanes', index, 'tolerance'], message: 'Toleransi lajur harus lebih kecil dari batas lajur.' })
    }
  })
})


const daysField = z.string().refine(value => integerInRange(value, 1), 'Masukkan jumlah hari di atas nol dalam bilangan bulat.')
export const retentionFormSchema = z.object({ days: daysField, photoDays: daysField })
