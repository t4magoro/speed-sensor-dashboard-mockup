import { initialAccessPolicy } from '@/domain/access'
import { initialRoleDefinitions } from '@/domain/accounts'
import { evidencePhotoId } from './evidence'
import { effectiveRule } from '@/domain/model'
import type { CaseStatus, WorkspaceSnapshot, Detection, Direction, Evidence, Point, PointConfig, User } from '@/domain/model'

const demoDay = '2026-12-02'
export const millisecondsPerDay = 86_400_000
export const demoCaseRevision = 2
export const seedAccounts: readonly User[] = [
  { id: 'u1', name: 'Rani Pratama', email: 'admin@demo.local', role: 'Admin', active: true },
  { id: 'u2', name: 'Dimas Saputra', email: 'hse@demo.local', role: 'HSE', active: true },
  { id: 'u3', name: 'Sari Lestari', email: 'viewer@demo.local', role: 'Viewer', active: true },
]

function dateAt(daysAgo: number, minutes: number) {
  const start = Date.parse(`${demoDay}T00:00:00+07:00`)
  return new Date(start - daysAgo * millisecondsPerDay + minutes * 60_000).toISOString()
}

function makeConfig(): PointConfig {
  return {
    limit: 20,
    tolerance: 5,
    lanes: {},
    allowed: 'Menuju',
    captureSpeed: true,
    captureWrong: true,
    warning: 'PELAN!',
    idle: 'BATAS',
    language: 'id',
    brightness: 75,
    brightnessMode: 'auto',
    scheduleMode: 'time',
    scheduleStart: '06:00',
    scheduleEnd: '22:00',
    idleDisplay: 'limit',
    showFaces: true,
    minDisplaySpeed: 8,
  }
}

export function makeDetection(point: Point, details: Pick<Detection, 'id' | 'time' | 'speed' | 'direction' | 'lane' | 'distance' | 'track'>): Detection {
  const { limit, tolerance } = effectiveRule(point.config, details.lane)
  const flags: Detection['flags'] = []
  if (details.speed > limit + tolerance) flags.push('speed')
  if (point.config.allowed !== 'Dua arah' && details.direction !== point.config.allowed) flags.push('wrong')
  return { ...details, point: point.id, limit, tolerance, flags }
}

type CaseSpec = [id: string, daysAgo: number, minutes: number, point: number, speed: number, direction: Direction,
  status: CaseStatus, originalPlate: string, verifiedPlate: string, evidence: Evidence, photoPlate?: string]

function caseSeeds(): CaseSpec[] {
  const repeatedPlate = 'ZZ 2041 HS'
  const cases: CaseSpec[] = [
    ['PLG-104', 0, 872, 0, 31, 'Menuju', 'Baru', 'ZZ 2014 HS', '', 'available', repeatedPlate],
    ['PLG-103', 0, 845, 1, 28, 'Menuju', 'Baru', '', '', 'available', 'ZZ 5910 LM'],
    ['PLG-102', 0, 799, 2, 19, 'Menjauh', 'Ditinjau', 'ZZ 5751 GD', '', 'available'],
    ['PLG-101', 0, 681, 0, 40, 'Menuju', 'Ditandai', repeatedPlate, repeatedPlate, 'available'],
    ['PLG-099', 0, 516, 1, 27, 'Menjauh', 'Diabaikan', '', '', 'unreadable'],
    ['PLG-097', 1, 782, 2, 34, 'Menuju', 'Ditandai', repeatedPlate, repeatedPlate, 'available'],
    ['PLG-092', 1, 619, 3, 17, 'Menjauh', 'Baru', '', '', 'missing'],
    ['PLG-086', 2, 472, 0, 34, 'Menuju', 'Ditandai', repeatedPlate, repeatedPlate, 'available'],
    ['PLG-071', 6, 619, 1, 27, 'Menuju', 'Ditandai', '', 'ZZ 8781 KA', 'available'],
    ['PLG-052', 9, 639, 2, 36, 'Menuju', 'Ditandai', 'ZZ 8781 KA', 'ZZ 8781 KA', 'available'],
    ['PLG-011', 100, 582, 1, 30, 'Menuju', 'Ditandai', '', repeatedPlate, 'available'],
  ]
  const existing = new Set(cases.map(([id]) => id))
  const plateSuffixes = ['DK', 'ER', 'FL', 'GT', 'HM', 'JN', 'KR', 'LS']
  const statuses = ['Baru', 'Ditinjau', 'Ditandai', 'Baru', 'Diabaikan', 'Ditandai', 'Baru'] as const
  for (let serial = 100; cases.length < 100; serial--) {
    const id = `PLG-${String(serial).padStart(3, '0')}`
    if (existing.has(id)) continue
    const point = (serial + Math.floor(serial / 5)) % 4
    const pattern = serial % 5
    const direction: Direction = pattern === 1 || pattern === 2 ? 'Menjauh' : 'Menuju'
    const speed = pattern === 1 ? 16 + serial % 7 : 27 + serial % 17
    const status = statuses[serial % statuses.length]
    const vehicle = (serial * 7) % 32
    const plate = `ZZ ${4100 + vehicle * 29} ${plateSuffixes[vehicle % plateSuffixes.length]}`
    const evidence: Evidence = serial % 13 === 0 ? 'missing' : status === 'Diabaikan' || serial % 9 === 0 ? 'unreadable' : 'available'
    const originalPlate = evidence === 'available' && (point === 0 || point === 2) ? plate : ''
    const verifiedPlate = evidence === 'available' && status === 'Ditandai' ? plate : ''
    cases.push([id, 2 + Math.floor((100 - serial) * 41 / 100), 365 + serial * 37 % 510, point, speed, direction, status,
      originalPlate, verifiedPlate, evidence, evidence === 'available' ? plate : undefined])
  }
  return cases
}

export function makeDemoData(): WorkspaceSnapshot {
  const now = dateAt(0, 872)
  const siteSpecs = [
    ['P01', 'Gerbang Utama', 'Lanjutan', 4, true],
    ['P02', 'Gudang', 'Standar', 0, true],
    ['P03', 'Pengolahan', 'Lanjutan', 2, true],
    ['P04', 'Bengkel', 'Standar', 0, false],
  ] as const
  const points: Point[] = siteSpecs.map(([id, name, pack, lanes, online]) => ({
    id, name, pack, lanes, online, radar: 'Normal', config: makeConfig(), pending: null, buffer: [],
    lastSeen: online ? now : dateAt(0, 828),
  }))
  const records: Detection[] = []
  const createRecord = (point: Point, time: string, speed: number, direction: Direction = 'Menuju', seed = 0, forcedLane?: number) =>
    makeDetection(point, {
      id: `DET-${String(records.length + 1).padStart(5, '0')}`,
      time,
      speed,
      direction,
      lane: point.lanes ? forcedLane ?? 1 + seed % point.lanes : null,
      distance: 15 + seed % 24,
      track: point.lanes ? `TR-${2300 + seed}` : null,
    })

  const baseline = [11, 15, 18, 19, 20, 20, 21, 22, 23, 25, 17, 19, 20, 13, 16, 21, 16]
  for (let day = 44; day >= 0; day--) {
    const count = day ? 49 + (day * 13) % 37 : 157
    for (let index = 0; index < count; index++) {
      const seed = day * 17 + index * 37
      const window = day ? 690 : 476
      const minutes = 345 + Math.floor(index * window / count)
      const point = points[(seed + Math.floor(index / 4)) % points.length]
      const speed = baseline[(seed + Math.floor(index / 5)) % baseline.length]
      records.push(createRecord(point, dateAt(day, minutes), speed, 'Menuju', seed))
    }
  }

  const notes = {
    Ditinjau: 'Bukti dibuka untuk pemeriksaan.',
    Ditandai: 'Kasus dicatat untuk tindak lanjut HSE.',
    Diabaikan: 'Kendaraan tidak dapat diidentifikasi dari cuplikan.',
  }
  function addCase([id, day, minutes, index, speed, direction, status, originalPlate, verifiedPlate, evidence, plate]: CaseSpec,
    serial: number, useCaseRecordId = false): WorkspaceSnapshot['cases'][number] {
    const point = points[index]
    const time = dateAt(day, minutes)
    const record = createRecord(point, time, speed, direction, serial + 13, id === 'PLG-104' ? 1 : undefined)
    if (useCaseRecordId) record.id = `DET-C${id.slice(4)}`
    records.push(record)
    const photoPlate = evidence === 'available' ? plate || verifiedPlate || originalPlate || undefined : undefined
    return {
      id, recordId: record.id, point: point.id, time, source: point.pack === 'Standar' ? 'CCTV' : 'LPR',
      status, originalPlate, verifiedPlate, evidence, plateUnreadable: evidence === 'unreadable',
      ...(evidence !== 'missing' && { photo: evidencePhotoId(photoPlate || id), photoPlate }),
      audit: status === 'Baru' ? [] : [{ time, actor: 'Dimas Saputra', before: 'Baru', after: status, note: notes[status] }],
    }
  }

  const specs = caseSeeds()
  // Keep the original detection IDs stable when adding records to saved demos.
  const existingCaseCount = 11
  const cases = specs.slice(0, existingCaseCount).map((spec, index) => addCase(spec, index))

  records.push(createRecord(points[1], dateAt(0, 863), 18))
  records.push(createRecord(points[2], dateAt(0, 865), 23))
  records.push(createRecord(points[3], dateAt(0, 822), 12))
  points[3].buffer.push(createRecord(points[3], dateAt(0, 851), 17))
  cases.push(...specs.slice(existingCaseCount).map((spec, index) => addCase(spec, index + existingCaseCount, true)))

  return {
    now, points, records, cases,
    accounts: seedAccounts.map(account => ({ ...account })),
    roles: initialRoleDefinitions(),
    permissions: initialAccessPolicy(),
    retention: { days: 365, photoDays: 90 },
    audit: [
      { time: dateAt(0, 446), actor: 'Rani Pratama', action: 'Aturan diterapkan', target: 'P01 Gerbang Utama', note: 'Batas 20 km/j · toleransi 5 km/j' },
      { time: dateAt(1, 935), actor: 'Rani Pratama', action: 'Retensi', target: 'Kebijakan data', note: 'Data disimpan 365 hari. Masa simpan foto naik dari 60 ke 90 hari.' },
      { time: dateAt(1, 520), actor: 'Rani Pratama', action: 'Aturan titik', target: 'P02 Gudang', note: 'Toleransi berubah dari 4 ke 5 km/j.' },
      { time: dateAt(2, 775), actor: 'Rani Pratama', action: 'Akses pengguna', target: 'Sari Lestari', note: 'Akun Viewer diaktifkan' },
    ],
  }
}

export function extendDemoCases(data: WorkspaceSnapshot) {
  const seed = makeDemoData()
  const liveCases = new Map(data.cases.map(entry => [entry.id, entry]))
  const liveRecordIds = new Set(data.records.map(record => record.id))
  const seededRecords = new Map(seed.records.map(record => [record.id, record]))
  for (const entry of seed.cases) {
    const live = liveCases.get(entry.id)
    if (live) {
      if (live.recordId === entry.recordId && !live.photo && entry.photo) {
        live.photo = entry.photo
        live.photoPlate = entry.photoPlate
      }
      continue
    }
    const record = seededRecords.get(entry.recordId)
    if (!record) continue
    if (!liveRecordIds.has(record.id)) data.records.push(record)
    data.cases.push(entry)
  }
}
