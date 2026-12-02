import { describe, expect, it } from 'vitest'
import type { Detection, Violation } from '@/domain/model'
import { listViolations } from './violation-list'

function violation(id: string, time: string, fields: Partial<Violation> = {}): Violation {
  return {
    id, recordId: id, time, point: 'P01', status: 'Baru', evidence: 'available',
    source: 'LPR', originalPlate: '', verifiedPlate: '', audit: [], ...fields,
  }
}

function detection(entry: Violation, speed: number): Detection {
  return {
    id: entry.recordId, time: entry.time, point: entry.point, speed, limit: 30,
    tolerance: 0, direction: 'Menuju', lane: 1, distance: 20, track: null, flags: ['speed'],
  }
}

describe('listViolations', () => {
  const newest = violation('PLG-104', '2026-05-25T09:00:00Z', { originalPlate: 'ZZ 2014 HS' })
  const older = violation('PLG-101', '2026-05-25T06:00:00Z', { verifiedPlate: 'ZZ 2041 HS', status: 'Ditandai' })
  const elsewhere = violation('PLG-098', '2026-05-24T09:00:00Z', { point: 'P02', verifiedPlate: 'ZZ 2041 HS' })
  const cases = [older, elsewhere, newest]
  const rows = [detection(newest, 47), detection(older, 58), detection(elsewhere, 65)]
  const records = new Map(rows.map((record) => [record.id, record]))

  it('counts statuses after scoping the point, date and search, before applying status', () => {
    const result = listViolations(cases, records, { point: 'P01', from: '2026-05-25', target: 'zz 20', status: 'Ditandai' })
    expect(result.counts).toEqual({ Baru: 1, Ditinjau: 0, Ditandai: 1, Diabaikan: 0 })
    expect(result.entries.map(({ id }) => id)).toEqual(['PLG-101'])
  })

  it('matches a plate with optional spaces and sorts all matches by speed', () => {
    expect(listViolations(cases, records, { target: 'zz2041 hs', sort: 'speed-high' }).entries.map(({ id }) => id))
      .toEqual(['PLG-098', 'PLG-101'])
    expect(listViolations(cases, records, { point: 'P01', kind: 'speed', sort: 'speed-high' }).entries.map(({ id }) => id))
      .toEqual(['PLG-101', 'PLG-104'])
  })
})
