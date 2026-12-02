import { describe, expect, it } from 'vitest'
import { makeDemoData } from './fixtures'
import { day } from '@/domain/model'

describe('case demo fixtures', () => {
  it('provides 100 distinct cases backed by the same detections used in logs and statistics', () => {
    const data = makeDemoData()
    const byId = new Map(data.records.map(record => [record.id, record]))
    expect(data.cases).toHaveLength(100)
    expect(new Set(data.cases.map(entry => entry.id)).size).toBe(100)
    expect(new Set(data.cases.map(entry => entry.recordId)).size).toBe(100)
    expect(byId.size).toBe(data.records.length)
    for (const entry of data.cases) {
      const detection = byId.get(entry.recordId)
      expect(detection).toMatchObject({ point: entry.point, time: entry.time })
      expect(detection?.flags.length).toBeGreaterThan(0)
      if (entry.evidence === 'available') expect(entry.photo).toBeTruthy()
    }
    expect(data.records.filter(record => day(record.time) === day(data.now))).toHaveLength(165)
    const repeating = data.cases.filter(entry => entry.photoPlate === 'ZZ 2041 HS')
    expect(repeating.length).toBeGreaterThan(2)
    expect(new Set(repeating.map(entry => entry.photo)).size).toBe(1)
    expect(data.cases.find(entry => entry.id === 'PLG-104')).toMatchObject({ originalPlate: 'ZZ 2014 HS', photoPlate: 'ZZ 2041 HS' })
  })

})
