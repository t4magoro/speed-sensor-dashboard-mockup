import { describe, expect, it } from 'vitest'
import { canAccess, canConfigure, canReview, isAdmin, initialAccessPolicy } from '@/domain/access'
import { boardScene, day, metrics, status, type PointConfig } from '@/domain/model'
import { makeDemoData } from '@/data/demo/fixtures'

// The server checks the same permissions (backend/app/Workspace.php, Commands.php); these are the page-side copies.
describe('access', () => {
  it('grants only the modules and actions specified for each role', () => {
    expect(canAccess(undefined, 'ringkasan')).toBe(false)
    expect(canAccess('Viewer', 'log-detail')).toBe(true)
    expect(canAccess('Viewer', 'pelanggaran-detail')).toBe(false)
    expect(canAccess('Viewer', 'cari-plat')).toBe(false)
    expect(canAccess('HSE', 'papan')).toBe(true)
    expect(canAccess('HSE', 'pengguna')).toBe(false)
    expect(canAccess('Admin', 'retensi')).toBe(true)
    expect(canAccess('Admin', 'unknown')).toBe(false)
    expect(canConfigure('HSE')).toBe(true)
    expect(canReview('Viewer')).toBe(false)
    expect(isAdmin('HSE')).toBe(false)
    expect(initialAccessPolicy().statistik).toEqual({ Admin: 'write', HSE: 'write', Viewer: 'read' })
  })
})

describe('board and statistics', () => {
  it('honors inclusive speed boundaries and uses nearest rank P85', () => {
    const config: PointConfig = makeDemoData().points[0].config
    const rows = [18, 20, 23, 25, 26, 31, 40].map((speed) => ({ speed, limit: 20, tolerance: 5 }))
    expect(rows.map((row) => status(row).label)).toEqual(['Aman', 'Aman', 'Mendekati batas', 'Mendekati batas', 'Melebihi batas', 'Melebihi batas', 'Berlebihan'])
    expect(rows.map(({ speed }) => boardScene(config, 'test', speed).mode)).toEqual(['safe', 'safe', 'near', 'near', 'over', 'over', 'extreme'])
    expect(boardScene(config, 'test', 40).value).toBe('PELAN!')
    expect(boardScene(config, 'test', 5).mode).toBe('idle')
    expect(boardScene(config, 'message').value).toBe('PELAN!')
    expect(metrics(rows)).toEqual({ count: 7, avg: 183 / 7, p85: 31, over: 500 / 7 })
    expect(metrics([])).toEqual({ count: 0, avg: null, p85: null, over: null })
    expect(day('2026-12-01T20:30:00Z')).toBe('2026-12-02')
  })
})
