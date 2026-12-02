import { isAdmin } from '@/domain/access'
import { effectiveRule, type Detection, type Point, type User, type WorkspaceSnapshot } from '@/domain/model'
import { updateBoard, updateRules } from '@/domain/point-config'
import type { RepositoryCommand, ScenarioValue } from '../contracts'
import { addAudit } from './audit'
import { makeDetection } from './fixtures'
import type { StoredDemo } from './storage'

function pointLabel(point: Point) {
  return `${point.id} ${point.name}`
}

export function findPoint(data: WorkspaceSnapshot, id: string) {
  const point = data.points.find((entry) => entry.id === id)
  if (!point) throw new Error('Titik pantau tidak ditemukan.')
  return point
}

export function saveConfiguration(data: WorkspaceSnapshot, user: User, time: string, command: Extract<RepositoryCommand, { type: 'rules' | 'board' }>) {
  const point = findPoint(data, command.point)
  const current = point.pending ?? point.config
  const board = command.type === 'board'
  const next = board ? updateBoard(current, command.values) : updateRules(point, current, command.values, isAdmin(user.role))

  if (point.online) {
    point.config = next
    point.pending = null
    point.appliedAt = time
  } else {
    point.pending = next
  }

  const summary = board
    ? `${next.warning} · ${next.brightness}% · ${next.scheduleMode === 'always' ? 'Selalu menyala' : `${next.scheduleStart}–${next.scheduleEnd} WIB`}`
    : `Batas dari ${current.limit} ke ${next.limit} km/j. Toleransi dari ${current.tolerance} ke ${next.tolerance} km/j.`
  addAudit(data, user, time, board ? 'Pengaturan papan LED' : 'Aturan titik', pointLabel(point), `${summary}${point.online ? '' : ' · menunggu sinkronisasi'}.`)

  if (!point.online) return 'Pengaturan disimpan dan menunggu sinkronisasi.'
  return board ? 'Pengaturan papan LED diterapkan.' : 'Aturan titik diperbarui.'
}

function sample(state: StoredDemo, point: Point, time: string) {
  const serial = state.nextSample++
  const lane = point.lanes ? 1 + (serial - 1) % point.lanes : null
  const { limit, tolerance } = effectiveRule(point.config, lane)
  const mode = (serial - 1) % 5
  const speed = mode === 2 || mode === 4 ? limit + tolerance + 1 : Math.max(limit / 2, limit - 3)
  const normalDirection = point.config.allowed === 'Menjauh' ? 'Menjauh' : 'Menuju'
  const reverseDirection = normalDirection === 'Menuju' ? 'Menjauh' : 'Menuju'
  const direction = mode >= 3 ? reverseDirection : normalDirection
  return makeDetection(point, { id: `DET-SIM-${point.id}-${serial}`, time, speed, direction, lane, distance: 26, track: lane ? `TR-SIM-${serial}` : null })
}

function deliver(data: WorkspaceSnapshot, point: Point, detections: Detection[]) {
  const known = new Set(data.records.map(({ id }) => id))
  for (const record of detections) {
    if (known.has(record.id)) continue
    known.add(record.id)
    data.records.push(record)
    if (!record.flags.length) continue

    const capture = (record.flags.includes('speed') && point.config.captureSpeed)
      || (record.flags.includes('wrong') && point.config.captureWrong)
    const source = point.pack === 'Lanjutan' ? 'LPR' : 'CCTV'
    data.cases.push({
      id: `PLG-${record.id.replace(/^DET-/, '')}`, recordId: record.id, point: point.id, time: record.time,
      source, status: 'Baru', originalPlate: capture && source === 'LPR' ? 'ZZ 3190 DM' : '', verifiedPlate: '',
      evidence: capture ? 'available' : 'missing', audit: [],
    })
  }
}

export function simulate(state: StoredDemo, user: User, point: Point, value: ScenarioValue, time: string) {
  const { data, offlineRadar } = state
  if (value === 'offline') {
    point.online = false
    if (point.radar === 'Normal') point.buffer.push(sample(state, point, time))
  } else if (value === 'online') {
    deliver(data, point, point.buffer)
    point.buffer = []
    point.online = true
    point.lastSeen = time
    point.radar = offlineRadar[point.id] ?? point.radar
    delete offlineRadar[point.id]
    if (point.pending) {
      point.config = point.pending
      point.pending = null
      point.appliedAt = time
      addAudit(data, user, time, 'Aturan diterapkan', pointLabel(point), 'Perangkat simulasi tersambung kembali.')
    }
  } else {
    const radar = { fault: 'Gangguan', idle: 'Siaga', normal: 'Normal' } as const
    if (point.online) {
      point.radar = radar[value]
      point.lastSeen = time
      if (value === 'normal') deliver(data, point, [sample(state, point, time)])
    } else {
      offlineRadar[point.id] = radar[value]
      if (value === 'normal') point.buffer.push(sample(state, point, time))
    }
  }
  return `${point.name} · ${point.online ? point.radar : 'Offline'}`
}
