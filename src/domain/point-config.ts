import { effectiveRule } from './model'
import type { Point, PointConfig } from './model'

const basicRules: (keyof PointConfig)[] = ['limit', 'tolerance', 'lanes']
const equipmentRules: (keyof PointConfig)[] = ['allowed', 'captureSpeed', 'captureWrong']
const boardSettings: (keyof PointConfig)[] = [
  'warning', 'idle', 'language', 'brightness', 'brightnessMode', 'scheduleMode',
  'scheduleStart', 'scheduleEnd', 'idleDisplay', 'showFaces', 'minDisplaySpeed',
]

const clock = /^([01]\d|2[0-3]):[0-5]\d$/

function validSpeedRule(limit: number, tolerance: number) {
  return Number.isFinite(limit) && limit > 0 && Number.isFinite(tolerance) && tolerance >= 0 && tolerance < limit
}

function assertAllowed(fields: Partial<PointConfig>, allowed: (keyof PointConfig)[]) {
  if (Object.keys(fields).some((field) => !allowed.includes(field as keyof PointConfig))) {
    throw new Error('Akun ini tidak memiliki izin untuk mengubah pengaturan tersebut.')
  }
}

export function updateRules(point: Point, current: PointConfig, values: Partial<PointConfig>, admin: boolean): PointConfig {
  assertAllowed(values, admin ? [...basicRules, ...equipmentRules] : basicRules)
  const next = { ...current, ...values }
  if (!validSpeedRule(next.limit, next.tolerance)) {
    throw new Error('Masukkan batas di atas nol dan toleransi yang lebih kecil dari batas.')
  }
  for (const laneKey of Object.keys(next.lanes)) {
    const lane = Number(laneKey)
    const { limit, tolerance } = effectiveRule(next, lane)
    if (!Number.isSafeInteger(lane) || lane < 1 || lane > point.lanes || !validSpeedRule(limit, tolerance)) {
      throw new Error(`Periksa batas dan toleransi lajur ${laneKey}.`)
    }
  }
  if (!['Menuju', 'Menjauh', 'Dua arah'].includes(next.allowed)
    || typeof next.captureSpeed !== 'boolean' || typeof next.captureWrong !== 'boolean') {
    throw new Error('Pilih arah dan pemicu foto yang tersedia.')
  }
  return next
}

export function updateBoard(current: PointConfig, values: Partial<PointConfig>): PointConfig {
  assertAllowed(values, boardSettings)
  const next = { ...current, ...values }
  next.warning = next.warning.trim()
  next.idle = next.idle.trim()
  if (!next.warning || !next.idle) throw new Error('Isi pesan pelanggaran dan siaga.')
  if (!Number.isInteger(next.brightness) || next.brightness < 0 || next.brightness > 100) {
    throw new Error('Isi kecerahan antara 0 dan 100 persen.')
  }
  if (!Number.isFinite(next.minDisplaySpeed) || next.minDisplaySpeed < 0
    || (values.minDisplaySpeed !== undefined && next.minDisplaySpeed > current.limit)) {
    throw new Error(`Isi kecepatan minimum antara 0 dan ${current.limit} km/j.`)
  }
  if (!['id', 'both', 'en'].includes(next.language) || !['limit', 'logo', 'blank'].includes(next.idleDisplay)
    || !['auto', 'schedule'].includes(next.brightnessMode) || !['always', 'time'].includes(next.scheduleMode)
    || typeof next.showFaces !== 'boolean') {
    throw new Error('Pilih mode tampilan, bahasa, kecerahan, dan jadwal yang tersedia.')
  }
  if (next.scheduleMode === 'time'
    && (!clock.test(next.scheduleStart) || !clock.test(next.scheduleEnd) || next.scheduleStart === next.scheduleEnd)) {
    throw new Error('Isi jam mulai dan selesai yang berbeda, atau pilih jadwal Selalu menyala.')
  }
  if (!clock.test(next.scheduleStart)) next.scheduleStart = current.scheduleStart
  if (!clock.test(next.scheduleEnd)) next.scheduleEnd = current.scheduleEnd
  return next
}
