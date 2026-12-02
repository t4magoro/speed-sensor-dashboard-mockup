import { beforeEach, describe, expect, it, vi } from 'vitest'
import { canAccess, canConfigure, canManage, canReview, isAdmin } from '@/domain/access'
import { boardScene, day, metrics, status } from '@/domain/model'
import { repository } from '../repository'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, value) },
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.stubGlobal('sessionStorage', memoryStorage())
})

describe('demo access', () => {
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
  })

  it('rejects invalid credentials and exposes only permitted snapshot data', async () => {
    await expect(repository.snapshot()).rejects.toThrow(/masuk/i)
    await expect(repository.login('viewer@demo.local', 'salah')).rejects.toThrow(/kata sandi/i)
    await repository.login(' Viewer@demo.local ', 'demo123')
    expect(repository.session()?.role).toBe('Viewer')
    expect(repository.accounts().map(({ email }) => email)).toContain('admin@demo.local')
    const data = await repository.snapshot()
    expect(data.records.length).toBeGreaterThan(2700)
    expect(data.points).toHaveLength(4)
    expect(data.cases).toEqual([])
    expect(data.accounts).toEqual([])
    expect(data.audit).toEqual([])
    expect(data.points.every(({ pending, buffer }) => pending === null && buffer.length === 0)).toBe(true)
    expect(JSON.stringify(data)).not.toMatch(/ZZ 2041 HS|originalPlate|verifiedPlate/)
    await expect(repository.mutate({ type: 'scenario', point: 'P01', value: 'offline' })).rejects.toThrow(/izin/i)
    repository.logout()
    expect(repository.session()).toBeNull()
  })

  it('rechecks the current account and protects the signed-in Admin', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await expect(repository.mutate({ type: 'account', id: 'u1', active: false, role: 'Viewer' })).rejects.toThrow(/admin/i)
    await repository.mutate({ type: 'account', id: 'u2', active: true, role: 'Viewer' })
    expect((await repository.login('hse@demo.local', 'demo123')).role).toBe('Viewer')
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'account', id: 'u2', active: false, role: 'HSE' })
    expect(repository.accounts().some(({ id }) => id === 'u2')).toBe(false)
    await expect(repository.login('hse@demo.local', 'demo123')).rejects.toThrow(/kata sandi/i)
  })

  it('lets only Admin create accounts with unique normalized emails and applied access', async () => {
    const draft = { type: 'create-account', name: ' Nadia Putri ', email: ' Nadia@demo.local ', role: 'Viewer', active: true } as const
    await expect(repository.mutate(draft)).rejects.toThrow(/masuk/i)
    await repository.login('hse@demo.local', 'demo123')
    await expect(repository.mutate(draft)).rejects.toThrow(/izin/i)

    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate(draft)
    await expect(repository.mutate({ ...draft, email: 'nadia@demo.local' })).rejects.toThrow(/sudah digunakan/i)
    await expect(repository.mutate({ ...draft, email: 'bukan-email' })).rejects.toThrow(/email/i)
    const adminData = await repository.snapshot()
    const account = adminData.accounts.find(user => user.email === 'nadia@demo.local')!
    expect(adminData.accounts).toHaveLength(4)
    expect(account).toMatchObject({ name: 'Nadia Putri', role: 'Viewer', active: true })
    expect(adminData.audit[0]).toMatchObject({ action: 'Pengguna ditambahkan', target: 'Nadia Putri' })
    expect(repository.accounts().some(user => user.id === account.id)).toBe(false)

    expect((await repository.login('nadia@demo.local', 'demo123')).role).toBe('Viewer')
    expect((await repository.snapshot()).accounts).toEqual([])
    await expect(repository.mutate(draft)).rejects.toThrow(/izin/i)
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'account', id: account.id, role: 'Viewer', active: false })
    await expect(repository.login('nadia@demo.local', 'demo123')).rejects.toThrow(/kata sandi/i)
  })

  it('ends the session when a newly created Admin restores the original dataset', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'create-account', name: 'Admin Tambahan', email: 'cadangan@demo.local', role: 'Admin', active: true })
    await repository.login('cadangan@demo.local', 'demo123')
    await repository.mutate({ type: 'reset' })
    expect(repository.session()).toBeNull()
    await expect(repository.login('cadangan@demo.local', 'demo123')).rejects.toThrow(/kata sandi/i)
    await expect(repository.login('admin@demo.local', 'demo123')).resolves.toMatchObject({ role: 'Admin' })
  })

  it('ends the session when a promoted demo Admin returns to their original role on reset', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'account', id: 'u2', role: 'Admin', active: true })
    await repository.login('hse@demo.local', 'demo123')
    await repository.mutate({ type: 'reset' })
    expect(repository.session()).toBeNull()
    await expect(repository.login('hse@demo.local', 'demo123')).resolves.toMatchObject({ role: 'HSE' })
  })

  it('changes the login email without changing the account identity or allowing duplicates', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await expect(repository.mutate({ type: 'account', id: 'u1', email: 'viewer@demo.local', role: 'Admin', active: true })).rejects.toThrow(/sudah digunakan/i)
    await repository.mutate({ type: 'account', id: 'u1', email: ' Admin.Baru@demo.local ', role: 'Admin', active: true })
    expect(repository.session()).toMatchObject({ id: 'u1', email: 'admin.baru@demo.local', role: 'Admin' })
    expect((await repository.snapshot()).audit[0]?.note).toBe('Email berubah dari admin@demo.local ke admin.baru@demo.local.')
    await expect(repository.login('admin@demo.local', 'demo123')).rejects.toThrow(/kata sandi/i)
    await expect(repository.login('admin.baru@demo.local', 'demo123')).resolves.toMatchObject({ id: 'u1', role: 'Admin' })
  })

  it('enforces read and write permissions individually and keeps account management with Admin', async () => {
    await repository.login('admin@demo.local', 'demo123')
    const policy = (await repository.snapshot()).permissions
    policy.papan.Viewer = 'write'
    policy['cari-plat'].Viewer = 'read'
    policy.statistik.Viewer = 'none'
    policy.pelanggaran.HSE = 'read'
    await repository.mutate({ type: 'permissions', values: policy })
    await expect(repository.mutate({ type: 'permissions', values: { ...policy, pengguna: { ...policy.pengguna, Admin: 'none' } } })).rejects.toThrow(/izin/i)

    await repository.login('viewer@demo.local', 'demo123')
    const viewer = await repository.snapshot()
    expect(canManage('Viewer', 'papan', viewer.permissions)).toBe(true)
    expect(canAccess('Viewer', 'statistik', viewer.permissions)).toBe(false)
    expect(viewer.cases.some(entry => entry.verifiedPlate)).toBe(true)
    expect(viewer.cases.every(entry => entry.originalPlate === '' && entry.evidence === 'missing' && entry.audit.length === 0)).toBe(true)
    await expect(repository.mutate({ type: 'board', point: 'P01', values: { warning: 'PELAN SEKARANG' } })).resolves.toHaveProperty('message')
    await expect(repository.mutate({ type: 'permissions', values: policy })).rejects.toThrow(/izin/i)
    await repository.login('hse@demo.local', 'demo123')
    expect(canAccess('HSE', 'pelanggaran-detail', repository.workspaceAccess().permissions)).toBe(true)
    await expect(repository.mutate({ type: 'review', id: 'PLG-104', status: 'Ditinjau' })).rejects.toThrow(/izin/i)
  })

  it('shows pending point rules separately when Admin only has read access to the board', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'board', point: 'P04', values: { warning: 'PESAN BARU' } })
    const { permissions } = await repository.snapshot()
    permissions.papan.Admin = 'read'
    await repository.mutate({ type: 'permissions', values: permissions })
    await repository.mutate({ type: 'rules', point: 'P04', values: { allowed: 'Dua arah' } })
    const { points } = await repository.snapshot()
    expect(points.find(point => point.id === 'P04')?.pending).toMatchObject({ allowed: 'Dua arah', warning: 'PELAN!' })
  })

  it('restores the versioned seed when the persisted dataset is incomplete', async () => {
    await repository.login('admin@demo.local', 'demo123')
    const key = localStorage.key(0)!
    const incomplete = JSON.parse(localStorage.getItem(key)!)
    delete incomplete.data.records
    localStorage.setItem(key, JSON.stringify(incomplete))
    const data = await repository.snapshot()
    expect(data.records.length).toBeGreaterThan(2700)
    expect(data.accounts).toHaveLength(3)
  })
})

describe('board and statistics', () => {
  it('honors inclusive speed boundaries and uses nearest rank P85', async () => {
    await repository.login('admin@demo.local', 'demo123')
    const config = (await repository.snapshot()).points[0].config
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

  it('keeps equipment and board changes restricted and validates lane rules', async () => {
    await repository.login('hse@demo.local', 'demo123')
    await expect(repository.mutate({ type: 'board', point: 'P01', values: { warning: 'HATI-HATI' } })).rejects.toThrow(/izin/i)
    await expect(repository.mutate({ type: 'rules', point: 'P01', values: { allowed: 'Dua arah' } })).rejects.toThrow(/izin/i)
    await expect(repository.mutate({ type: 'rules', point: 'P01', values: { lanes: { 2: { limit: 5 } } } })).rejects.toThrow(/lajur/i)
    await repository.mutate({ type: 'rules', point: 'P01', values: { lanes: { 2: { limit: 25 } } } })
    expect((await repository.snapshot()).points[0].config.lanes[2]).toEqual({ limit: 25 })
    await repository.login('admin@demo.local', 'demo123')
    await expect(repository.mutate({ type: 'board', point: 'P01', values: { brightness: 101 } })).rejects.toThrow(/kecerahan/i)
    await expect(repository.mutate({ type: 'board', point: 'P01', values: { scheduleEnd: '06:00' } })).rejects.toThrow(/jadwal/i)
  })

  it('merges pending edits and sends buffered detections once under the old lane rule', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'rules', point: 'P01', values: { lanes: { 1: { limit: 25 } } } })
    const before = await repository.snapshot()
    await repository.mutate({ type: 'scenario', point: 'P01', value: 'offline' })
    await repository.mutate({ type: 'board', point: 'P01', values: { warning: 'HATI-HATI' } })
    await repository.mutate({ type: 'rules', point: 'P01', values: { limit: 30, lanes: {} } })
    const offline = await repository.snapshot()
    expect(offline.records).toHaveLength(before.records.length)
    expect(offline.points[0].config.limit).toBe(20)
    expect(offline.points[0].pending).toMatchObject({ limit: 30, warning: 'HATI-HATI' })
    await repository.mutate({ type: 'scenario', point: 'P01', value: 'online' })
    await repository.mutate({ type: 'scenario', point: 'P01', value: 'online' })
    const online = await repository.snapshot()
    expect(online.points[0].config).toMatchObject({ limit: 30, warning: 'HATI-HATI' })
    expect(online.points[0].pending).toBeNull()
    expect(online.records).toHaveLength(before.records.length + 1)
    expect(online.records[0]).toMatchObject({ point: 'P01', lane: 1, limit: 25, tolerance: 5 })
    await repository.mutate({ type: 'scenario', point: 'P01', value: 'normal' })
    expect((await repository.snapshot()).records[0]).toMatchObject({ point: 'P01', limit: 30, tolerance: 5 })
  })

  it('shows HSE pending speed rules and only active equipment and board settings', async () => {
    await repository.login('admin@demo.local', 'demo123')
    await repository.mutate({ type: 'board', point: 'P04', values: { warning: 'HATI-HATI' } })
    await repository.mutate({ type: 'rules', point: 'P04', values: { limit: 25, allowed: 'Dua arah' } })
    await repository.login('hse@demo.local', 'demo123')
    const hse = (await repository.snapshot()).points.find(({ id }) => id === 'P04')
    expect(hse?.pending).toMatchObject({ limit: 25, allowed: 'Menuju', warning: 'PELAN!' })
    await repository.mutate({ type: 'rules', point: 'P04', values: { limit: 30 } })
    await repository.login('admin@demo.local', 'demo123')
    const admin = (await repository.snapshot()).points.find(({ id }) => id === 'P04')
    expect(admin?.pending).toMatchObject({ limit: 30, allowed: 'Dua arah', warning: 'HATI-HATI' })
  })

  it('uses the capture switches from the time of a buffered detection and creates one case per record', async () => {
    await repository.login('admin@demo.local', 'demo123')
    const point = 'P01'
    await repository.mutate({ type: 'scenario', point, value: 'normal' })
    await repository.mutate({ type: 'scenario', point, value: 'normal' })
    await repository.mutate({ type: 'scenario', point, value: 'offline' })
    await repository.mutate({ type: 'rules', point, values: { captureSpeed: false, captureWrong: false } })
    await repository.mutate({ type: 'scenario', point, value: 'online' })
    await repository.mutate({ type: 'scenario', point, value: 'normal' })
    await repository.mutate({ type: 'scenario', point, value: 'normal' })
    const { cases, records } = await repository.snapshot()
    const buffered = records.find(({ id }) => id === 'DET-SIM-P01-3')!
    const combined = records.find(({ id }) => id === 'DET-SIM-P01-5')!
    expect(buffered.flags).toEqual(['speed'])
    expect(cases.find(({ recordId }) => recordId === buffered.id)?.evidence).toBe('available')
    expect(combined.flags).toEqual(['speed', 'wrong'])
    const combinedCases = cases.filter(({ recordId }) => recordId === combined.id)
    expect(combinedCases).toHaveLength(1)
    expect(combinedCases[0]).toMatchObject({ evidence: 'missing', originalPlate: '' })
  })
})

describe('retention and case review', () => {
  it('derives expired evidence and filters retained logs without rewriting the fixture', async () => {
    await repository.login('admin@demo.local', 'demo123')
    expect((await repository.snapshot()).cases.find(({ id }) => id === 'PLG-011')?.evidence).toBe('expired')
    await repository.mutate({ type: 'retention', values: { days: 365, photoDays: 120 } })
    expect((await repository.snapshot()).cases.find(({ id }) => id === 'PLG-011')?.evidence).toBe('available')
    await repository.mutate({ type: 'retention', values: { days: 45, photoDays: 90 } })
    const scoped = await repository.snapshot()
    expect(scoped.cases.some(({ id }) => id === 'PLG-011')).toBe(false)
    expect(scoped.audit[0].action).toBe('Retensi')
    await expect(repository.mutate({ type: 'review', id: 'PLG-011', status: 'Ditinjau', note: 'Arsip' })).rejects.toThrow(/kasus/i)
    await repository.mutate({ type: 'reset' })
    expect((await repository.snapshot()).retention).toEqual({ days: 365, photoDays: 90 })
  })

  it('requires explicit review and a note for final decisions or corrected LPR readings', async () => {
    await repository.login('hse@demo.local', 'demo123')
    const id = 'PLG-104'
    await expect(repository.mutate({ type: 'review', id, status: 'Ditandai', note: 'Bukti jelas.' })).rejects.toThrow(/tinjau/i)
    await repository.mutate({ type: 'review', id, status: 'Ditinjau' })
    await expect(repository.mutate({ type: 'review', id, status: 'Ditinjau', plate: 'ZZ 2041 HS' })).rejects.toThrow(/catatan/i)
    await expect(repository.mutate({ type: 'review', id, status: 'Ditandai', plate: 'ZZ 2014 HS' })).rejects.toThrow(/catatan/i)
    await repository.mutate({ type: 'review', id, status: 'Ditandai', plate: ' zz  2041 hs ', note: 'Koreksi urutan angka.' })
    const entry = (await repository.snapshot()).cases.find((item) => item.id === id)
    expect(entry).toMatchObject({ status: 'Ditandai', originalPlate: 'ZZ 2014 HS', verifiedPlate: 'ZZ 2041 HS' })
    expect(entry?.audit.at(-1)).toMatchObject({ actor: 'Dimas Saputra', beforePlate: 'ZZ 2014 HS', afterPlate: 'ZZ 2041 HS', note: 'Koreksi urutan angka.' })
    await expect(repository.mutate({ type: 'review', id, status: 'Ditinjau' })).rejects.toThrow(/alasan/i)
    await repository.mutate({ type: 'review', id, status: 'Ditinjau', note: 'Verifikasi ulang.' })
    expect((await repository.snapshot()).cases.find((item) => item.id === id)?.status).toBe('Ditinjau')
  })

  it('records a first CCTV plate independently of the original LPR field', async () => {
    await repository.login('hse@demo.local', 'demo123')
    const id = 'PLG-103'
    await repository.mutate({ type: 'review', id, status: 'Ditinjau' })
    await repository.mutate({ type: 'review', id, status: 'Ditinjau', plate: 'ZZ 3214 HS' })
    const entry = (await repository.snapshot()).cases.find((item) => item.id === id)
    expect(entry).toMatchObject({ originalPlate: '', verifiedPlate: 'ZZ 3214 HS', source: 'CCTV' })
    expect(entry?.audit.at(-1)).toMatchObject({ beforePlate: '', afterPlate: 'ZZ 3214 HS' })
  })
})
