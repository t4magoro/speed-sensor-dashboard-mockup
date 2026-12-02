import { day, plateKey, type CaseStatus, type Detection, type Flag, type Violation } from '@/domain/model'
import type { WorkspaceSearch } from '@/app/workspace/search'

export const caseStatuses: CaseStatus[] = ['Baru', 'Ditinjau', 'Ditandai', 'Diabaikan']
export const caseKinds: Record<Flag, string> = { speed: 'Melebihi batas', wrong: 'Melawan arah' }
export const caseOrders = {
  new: 'Waktu terbaru',
  old: 'Waktu terlama',
  'speed-high': 'Kecepatan tertinggi',
  'speed-low': 'Kecepatan terendah',
} as const

export function caseScope(cases: readonly Violation[], search: WorkspaceSearch) {
  return cases.filter((entry) => {
    const occurred = day(entry.time)
    return (!search.point || search.point === entry.point)
      && (!search.from || occurred >= search.from)
      && (!search.to || occurred <= search.to)
  })
}

export function listViolations(cases: readonly Violation[], records: ReadonlyMap<string, Detection>, search: WorkspaceSearch) {
  const query = plateKey(search.target ?? '')
  const scope = caseScope(cases, search).filter((entry) => {
    const record = records.get(entry.recordId)
    const matchesKind = !search.kind || record?.flags.includes(search.kind as Flag)
    const matchesSearch = !query || [entry.id, entry.verifiedPlate, entry.originalPlate].some((value) => plateKey(value).includes(query))
    return matchesKind && matchesSearch
  })
  const counts: Record<CaseStatus, number> = { Baru: 0, Ditinjau: 0, Ditandai: 0, Diabaikan: 0 }
  for (const entry of scope) counts[entry.status]++

  const entries = scope.filter((entry) => !search.status || search.status === entry.status)
  entries.sort((left, right) => {
    const recent = Date.parse(right.time) - Date.parse(left.time) || left.id.localeCompare(right.id)
    if (search.sort === 'old') return -recent
    if (search.sort === 'speed-high' || search.sort === 'speed-low') {
      const leftSpeed = records.get(left.recordId)?.speed
      const rightSpeed = records.get(right.recordId)?.speed
      if (leftSpeed === undefined || rightSpeed === undefined) {
        return Number(leftSpeed === undefined) - Number(rightSpeed === undefined) || recent
      }
      const difference = search.sort === 'speed-high' ? rightSpeed - leftSpeed : leftSpeed - rightSpeed
      return difference || recent
    }
    return recent
  })
  return { entries, counts, total: scope.length }
}
