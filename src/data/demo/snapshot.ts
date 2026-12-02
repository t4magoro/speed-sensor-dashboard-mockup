import { canAccess, canManage, isAdmin, type AccessPolicy } from '@/domain/access'
import type { Point, Role, Violation, WorkspaceSnapshot } from '@/domain/model'
import { auditNote } from './audit'
import { millisecondsPerDay } from './fixtures'

export function retainedSince(data: WorkspaceSnapshot) {
  return Date.parse(data.now) - data.retention.days * millisecondsPerDay
}

function newestFirst<T extends { time: string }>(left: T, right: T) {
  return right.time.localeCompare(left.time)
}

function visiblePoint(point: Point, role: Role, permissions: AccessPolicy): Point {
  const view = { ...point, buffer: [] }
  if (!canManage(role, 'papan', permissions)) view.pending = null
  if (!canManage(role, 'papan', permissions) && canManage(role, 'pengaturan', permissions) && point.pending) {
    const { limit, tolerance, lanes, allowed, captureSpeed, captureWrong } = point.pending
    const rulesDraft = { ...point.config, limit, tolerance, lanes, ...(isAdmin(role) ? { allowed, captureSpeed, captureWrong } : {}) }
    if (JSON.stringify(rulesDraft) !== JSON.stringify(point.config)) view.pending = rulesDraft
  }
  return view
}

function expiryView(entry: Violation, expiredBefore: number): Violation {
  if (entry.evidence !== 'missing' && Date.parse(entry.time) < expiredBefore) {
    const { photo, photoPlate, ...withoutPhoto } = entry
    return { ...withoutPhoto, evidence: 'expired' }
  }
  return entry
}

export function scopedSnapshot(data: WorkspaceSnapshot, role: Role): WorkspaceSnapshot {
  const since = retainedSince(data)
  const retained = (row: { time: string }) => Date.parse(row.time) >= since
  const expiredBefore = Date.parse(data.now) - data.retention.photoDays * millisecondsPerDay
  const { permissions } = data
  const maySeeAccounts = canAccess(role, 'pengguna', permissions)
  const maySeeEvidence = canAccess(role, 'pelanggaran', permissions)
  const maySeePlates = canAccess(role, 'cari-plat', permissions) || canAccess(role, 'berulang', permissions)
  const cases = maySeeEvidence || maySeePlates ? data.cases.filter(retained).sort(newestFirst).map(row => {
    if (maySeeEvidence) return expiryView(row, expiredBefore)
    const { photo, photoPlate, ...withoutPhoto } = row
    return { ...withoutPhoto, originalPlate: '', evidence: 'missing' as const, plateUnreadable: undefined, audit: [] }
  }) : []
  return {
    now: data.now,
    points: data.points.map((point) => visiblePoint(point, role, permissions)),
    records: data.records.filter(retained).sort(newestFirst),
    cases,
    accounts: maySeeAccounts ? data.accounts : [],
    roles: maySeeAccounts ? data.roles : [],
    permissions,
    retention: data.retention,
    audit: canAccess(role, 'audit', permissions) ? data.audit.map(entry => ({ ...entry, note: auditNote(entry.note) })) : [],
  }
}
