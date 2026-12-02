import { beforeEach, expect, it, vi } from 'vitest'
import { canAccess, canManage, initialAccessPolicy, moduleIds } from '@/domain/access'
import { repository } from '../repository'

const storageKey = 'speed-monitoring-demo-v1'
const draft = { type: 'create-role', name: 'Operator Shift', description: 'Memeriksa log kendaraan.' } as const

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }
}

async function signIn(account = 'admin') {
  await repository.login(`${account}@demo.local`, 'demo123')
}

async function createRole() {
  await repository.mutate(draft)
  return (await repository.snapshot()).roles.find(role => role.name === draft.name)!
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.stubGlobal('sessionStorage', memoryStorage())
})

it('creates a role with no permissions and rejects duplicate names', async () => {
  await signIn()
  const role = await createRole()
  expect(role).toMatchObject({ id: expect.stringMatching(/^role-/), name: draft.name, description: draft.description })
  const { permissions } = await repository.snapshot()
  expect(moduleIds.filter(module => canAccess(role.id, module, permissions))).toEqual([])
  await expect(repository.mutate({ ...draft, name: ' operator  shift ' })).rejects.toThrow(/sudah digunakan/i)
  await expect(repository.mutate({ ...draft, name: 'hse' })).rejects.toThrow(/sudah digunakan/i)
})

it('keeps permissions and account assignments connected to a role after a rename', async () => {
  await signIn()
  const role = await createRole()
  const { permissions } = await repository.snapshot()
  const access = Object.fromEntries(moduleIds.map(module => [module, permissions[module][role.id] ?? 'none']))
  await repository.mutate({ type: 'update-role', id: role.id, name: 'Operator Gerbang', description: '', permissions: { ...access, log: 'read', statistik: 'write' } })
  await repository.mutate({ type: 'account', id: 'u2', role: role.id, active: true })
  const { audit } = await repository.snapshot()
  expect(audit[0]?.note).toContain('Operator Gerbang')
  expect(audit[1]).toMatchObject({ action: 'Peran diperbarui', target: 'Operator Gerbang' })
  await signIn('hse')
  const workspace = repository.workspaceAccess()
  expect(workspace).toMatchObject({ user: { role: role.id }, roleName: 'Operator Gerbang' })
  expect(canAccess(role.id, 'log', workspace.permissions)).toBe(true)
  expect(canManage(role.id, 'statistik', workspace.permissions)).toBe(true)
  expect(canAccess(role.id, 'pelanggaran', workspace.permissions)).toBe(false)
  expect(repository.accounts().find(account => account.id === 'u2')?.roleName).toBe('Operator Gerbang')
  expect((await repository.snapshot()).roles).toEqual([])
  await expect(repository.mutate({ ...draft, name: 'Peran lain' })).rejects.toThrow(/izin/i)
})

it('protects system roles and assigned roles and removes an unused role from the permissions matrix', async () => {
  await signIn()
  const role = await createRole()
  await expect(repository.mutate({ type: 'delete-role', id: 'HSE' })).rejects.toThrow(/bawaan/i)
  await expect(repository.mutate({ type: 'update-role', id: 'Admin', name: 'Pengelola', description: '' })).rejects.toThrow(/bawaan/i)
  await repository.mutate({ type: 'account', id: 'u2', role: role.id, active: false })
  await expect(repository.mutate({ type: 'delete-role', id: role.id })).rejects.toThrow(/masih digunakan/i)
  await repository.mutate({ type: 'account', id: 'u2', role: 'HSE', active: true })
  await repository.mutate({ type: 'delete-role', id: role.id })
  const { roles, permissions } = await repository.snapshot()
  expect(roles.some(entry => entry.id === role.id)).toBe(false)
  expect(moduleIds.every(module => !(role.id in permissions[module]))).toBe(true)
  expect(canAccess(role.id, 'ringkasan', permissions)).toBe(false)
  await expect(repository.mutate({ type: 'account', id: 'u2', role: role.id, active: true })).rejects.toThrow(/peran/i)
})

it('migrates saved roles and preserves legacy permission restrictions', async () => {
  await signIn()
  const old = JSON.parse(localStorage.getItem(storageKey)!)
  delete old.data.roles
  old.data.permissions.statistik = { Admin: 'read', HSE: 'none', Viewer: 'read' }
  old.data.permissions.laporan.Viewer = 'read'
  localStorage.setItem(storageKey, JSON.stringify(old))

  const { roles, permissions } = await repository.snapshot()
  expect(roles.map(role => role.id)).toEqual(['Admin', 'HSE', 'Viewer'])
  expect(permissions.statistik).toEqual({ Admin: 'write', HSE: 'none', Viewer: 'read' })
  expect(permissions.laporan.Viewer).toBe('read')
  expect(initialAccessPolicy().statistik).toEqual({ Admin: 'write', HSE: 'write', Viewer: 'read' })
})
