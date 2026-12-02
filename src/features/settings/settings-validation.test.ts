import { describe, expect, it } from 'vitest'
import { boardFormSchema, ruleFormSchema } from './settings-validation'

const validBoard = {
  warning: ' PELAN! ', idle: 'BATAS', idleDisplay: 'limit', language: 'id',
  minDisplaySpeed: '8', showFaces: true, brightness: '75', brightnessMode: 'auto',
  scheduleMode: 'time', scheduleStart: '22:00', scheduleEnd: '06:00',
}

describe('pengaturan papan', () => {
  it('trims messages and accepts an overnight schedule', () => {
    expect(boardFormSchema(20).parse(validBoard).warning).toBe('PELAN!')
  })

  it('requires a brightness value, including when 0% is allowed', () => {
    expect(boardFormSchema(20).safeParse({ ...validBoard, brightness: '' }).success).toBe(false)
    expect(boardFormSchema(20).safeParse({ ...validBoard, brightness: '0' }).success).toBe(true)
  })

  it('requires distinct clocks only for a timed schedule', () => {
    const equal = { ...validBoard, scheduleEnd: validBoard.scheduleStart }
    expect(boardFormSchema(20).safeParse(equal).success).toBe(false)
    expect(boardFormSchema(20).safeParse({ ...equal, scheduleMode: 'always' }).success).toBe(true)
  })

  it('requires the board minimum to stay within the point limit', () => {
    expect(boardFormSchema(7).safeParse(validBoard).success).toBe(false)
  })
})

describe('aturan titik', () => {
  const rules = {
    limit: '20', tolerance: '5', lanes: [{ limit: '', tolerance: '' }],
    allowed: 'Menuju', captureSpeed: true, captureWrong: true,
  }

  it('validates a partial lane override against the inherited point values', () => {
    expect(ruleFormSchema.safeParse({ ...rules, lanes: [{ limit: '10', tolerance: '' }] }).success).toBe(true)
    const invalid = ruleFormSchema.safeParse({ ...rules, lanes: [{ limit: '5', tolerance: '' }] })
    expect(invalid.error?.issues[0]?.path).toEqual(['lanes', 0, 'tolerance'])
  })

  it('requires the point tolerance to be lower than its limit', () => {
    expect(ruleFormSchema.safeParse({ ...rules, tolerance: '20' }).success).toBe(false)
  })

  it('accepts fractional speeds within the configured range', () => {
    expect(ruleFormSchema.safeParse({ ...rules, limit: '20.5', tolerance: '2.5' }).success).toBe(true)
  })
})
