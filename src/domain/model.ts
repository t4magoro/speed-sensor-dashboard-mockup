import type { AccessPolicy } from './access'

export type SystemRole = 'Admin' | 'HSE' | 'Viewer'
export type CustomRole = `role-${string}`
export type Role = SystemRole | CustomRole

export interface RoleDefinition {
  id: Role
  name: string
  description: string
}
export type Direction = 'Menuju' | 'Menjauh'
export type RadarStatus = 'Normal' | 'Siaga' | 'Gangguan'
export type Flag = 'speed' | 'wrong'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
}

export interface LaneRule {
  limit?: number
  tolerance?: number
}

export interface PointConfig {
  limit: number
  tolerance: number
  lanes: Partial<Record<number, LaneRule>>
  allowed: Direction | 'Dua arah'
  captureSpeed: boolean
  captureWrong: boolean
  warning: string
  idle: string
  language: 'id' | 'en' | 'both'
  brightness: number
  brightnessMode: 'auto' | 'schedule'
  scheduleMode: 'always' | 'time'
  scheduleStart: string
  scheduleEnd: string
  idleDisplay: 'limit' | 'logo' | 'blank'
  showFaces: boolean
  minDisplaySpeed: number
}

export interface Point {
  id: string
  name: string
  pack: 'Standar' | 'Advanced'
  lanes: number
  online: boolean
  radar: RadarStatus
  config: PointConfig
  pending: PointConfig | null
  buffer: Detection[]
  lastSeen: string
  appliedAt?: string
}

export interface Detection {
  id: string
  point: string
  time: string
  speed: number
  limit: number
  tolerance: number
  direction: Direction
  lane: number | null
  distance: number
  track: string | null
  flags: Flag[]
}

export type Evidence = 'available' | 'missing' | 'unreadable' | 'expired'
export type CaseStatus = 'Baru' | 'Ditinjau' | 'Ditandai' | 'Diabaikan'

export interface CaseHistoryEntry {
  time: string
  actor: string
  note: string
  before: string
  after: string
  beforePlate?: string
  afterPlate?: string
}

export interface Violation {
  id: string
  recordId: string
  point: string
  time: string
  source: 'CCTV' | 'LPR'
  status: CaseStatus
  originalPlate: string
  verifiedPlate: string
  evidence: Evidence
  photo?: string
  photoPlate?: string
  photoUrl?: string // a photo the device uploaded; photo/photoPlate are the dashboard's sample illustrations
  plateUnreadable?: boolean
  audit: CaseHistoryEntry[]
}

export interface AuditEntry {
  time: string
  actor: string
  action: string
  target: string
  note: string
}

export interface Retention {
  days: number
  photoDays: number
}

export interface WorkspaceSnapshot {
  now: string
  points: Point[]
  records: Detection[]
  cases: Violation[]
  accounts: User[]
  roles: RoleDefinition[]
  permissions: AccessPolicy
  retention: Retention
  audit: AuditEntry[]
}

export type SpeedStatus =
  | { label: 'Aman'; tone: 'good' }
  | { label: 'Mendekati batas'; tone: 'warn' }
  | { label: 'Melebihi batas' | 'Berlebihan'; tone: 'bad' }

export type BoardMode = 'safe' | 'near' | 'over' | 'message' | 'extreme' | 'idle' | 'fault' | 'test'
export interface BoardScene {
  mode: Exclude<BoardMode, 'test'>
  value: string | number
  unit: string
  note: string
  face: string
}

const timeZone = 'Asia/Jakarta'
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
const dateFormat = new Intl.DateTimeFormat('id-ID', { timeZone, day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })

type Timestamp = string | Date | null | undefined

function formatDate(format: Intl.DateTimeFormat, value: Timestamp, empty = '—') {
  if (!value) return empty
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime()) ? empty : format.format(timestamp)
}

export function num(value: number | string | null | undefined) {
  return value == null || !Number.isFinite(Number(value)) ? '—' : numberFormat.format(Number(value))
}

export function time(value: Timestamp) {
  return formatDate(timeFormat, value)
}

export function date(value: Timestamp) {
  return formatDate(dateFormat, value)
}

export function day(value: Timestamp) {
  return formatDate(dayFormat, value, '')
}

export function normalizePlate(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, ' ')
}

export function plateKey(value: string) {
  return normalizePlate(value).replaceAll(' ', '')
}

function speedMode({ speed, limit, tolerance }: Pick<Detection, 'speed' | 'limit' | 'tolerance'>) {
  if (speed >= limit * 2) return 'extreme'
  if (speed > limit + tolerance) return 'over'
  if (speed > limit) return 'near'
  return 'safe'
}

const speedStatuses: Record<ReturnType<typeof speedMode>, SpeedStatus> = {
  safe: { label: 'Aman', tone: 'good' },
  near: { label: 'Mendekati batas', tone: 'warn' },
  over: { label: 'Melebihi batas', tone: 'bad' },
  extreme: { label: 'Berlebihan', tone: 'bad' },
}

export function status(row: Pick<Detection, 'speed' | 'limit' | 'tolerance'>): SpeedStatus {
  return speedStatuses[speedMode(row)]
}

export function metrics(rows: readonly Pick<Detection, 'speed' | 'limit'>[]) {
  const count = rows.length
  if (!count) return { count, avg: null, p85: null, over: null }
  const speeds = rows.map(({ speed }) => speed).sort((left, right) => left - right)
  return {
    count,
    avg: speeds.reduce((sum, speed) => sum + speed, 0) / count,
    p85: speeds[Math.ceil(0.85 * count) - 1] ?? null,
    over: 100 * rows.filter(({ speed, limit }) => speed > limit).length / count,
  }
}

export function boardScene(config: PointConfig, mode: BoardMode, speed?: number | string | null): BoardScene {
  const { limit, tolerance, warning, idle, idleDisplay, showFaces } = config
  const minimum = Math.min(config.minDisplaySpeed, limit)
  const units = { id: 'km/j', both: 'km/j · km/h', en: 'km/h' }[config.language]
  let test: number | undefined
  if (mode === 'test') {
    test = String(speed ?? '').trim() ? Number(speed) : NaN
    if (!Number.isFinite(test) || test < 0) {
      return { mode: 'idle', value: '–', unit: '', note: 'Masukkan kecepatan uji nol atau lebih.', face: '' }
    }
    mode = test < minimum ? 'idle' : speedMode({ speed: test, limit, tolerance })
  }

  type Slide = [value: string | number, unit: string, note: string, face?: string]
  const idleScenes: Record<PointConfig['idleDisplay'], Slide> = {
    limit: [idle, `${num(limit)} ${units}`, 'Papan menunjukkan batas saat jalur lengang.'],
    logo: ['GGP', '', 'Inisial lokasi pada tampilan logo pabrik.'],
    blank: ['', '', 'Papan kosong saat siaga.'],
  }
  const scenes: Record<BoardScene['mode'], Slide> = {
    safe: [test ?? Math.max(minimum, limit - 2), units, 'Kecepatan hingga batas.', '☺'],
    near: tolerance
      ? [test ?? limit + Math.min(tolerance, Math.ceil(tolerance / 2)), units, 'Di atas batas dalam rentang toleransi.']
      : ['–', '', `Toleransi 0 ${units} membuat keadaan ini tidak aktif.`],
    over: [test ?? limit + tolerance + Math.min(1, (limit - tolerance) / 2), units, 'Fase angka. Angka dan pesan bergantian setiap detik.'],
    message: [warning, '', 'Fase pesan saat kecepatan melebihi toleransi.', '☹'],
    extreme: [warning, '', 'Kecepatan minimal dua kali batas. Papan berkedip tanpa menampilkan angka.', '☹'],
    idle: idleScenes[idleDisplay],
    fault: ['–', '', 'Radar tidak merespons.'],
  }
  const [value, unit, description, face = ''] = scenes[mode]
  const note = test != null && mode === 'idle'
    ? `Kecepatan di bawah ${num(minimum)} ${units}. ${description}`
    : description
  return { mode, value, unit, note, face: showFaces ? face : '' }
}

export function effectiveRule(config: PointConfig, lane: number | null) {
  const rule = lane === null ? undefined : config.lanes[lane]
  return { limit: rule?.limit ?? config.limit, tolerance: rule?.tolerance ?? config.tolerance }
}
