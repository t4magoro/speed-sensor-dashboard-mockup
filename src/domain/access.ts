import { systemRoleIds } from './accounts'
import type { CustomRole, Role, RoleDefinition, SystemRole } from './model'

export const moduleIds = [
  'ringkasan', 'titik', 'log', 'statistik', 'pelanggaran', 'cari-plat', 'berulang', 'laporan',
  'papan', 'pengaturan', 'pengguna', 'retensi', 'audit',
] as const

export type ModuleId = typeof moduleIds[number]
export type AccessLevel = 'none' | 'read' | 'write'
export type AccessPolicy = Record<ModuleId, Record<SystemRole, AccessLevel> & Partial<Record<CustomRole, AccessLevel>>>
export type RolePermissions = Partial<Record<ModuleId, AccessLevel>>

const readOnlyLevels = ['none', 'read'] as const
const editableLevels = ['none', 'read', 'write'] as const
const editableModules = new Set<ModuleId>(['titik', 'log', 'statistik', 'pelanggaran', 'laporan', 'papan', 'pengaturan', 'retensi'])
const defaultPolicy: AccessPolicy = {
  ringkasan: { Admin: 'read', HSE: 'read', Viewer: 'read' },
  titik: { Admin: 'write', HSE: 'write', Viewer: 'read' },
  log: { Admin: 'write', HSE: 'write', Viewer: 'read' },
  statistik: { Admin: 'write', HSE: 'write', Viewer: 'read' },
  pelanggaran: { Admin: 'write', HSE: 'write', Viewer: 'none' },
  'cari-plat': { Admin: 'read', HSE: 'read', Viewer: 'none' },
  berulang: { Admin: 'read', HSE: 'read', Viewer: 'none' },
  laporan: { Admin: 'write', HSE: 'write', Viewer: 'none' },
  papan: { Admin: 'write', HSE: 'read', Viewer: 'none' },
  pengaturan: { Admin: 'write', HSE: 'write', Viewer: 'none' },
  pengguna: { Admin: 'write', HSE: 'none', Viewer: 'none' },
  retensi: { Admin: 'write', HSE: 'none', Viewer: 'none' },
  audit: { Admin: 'read', HSE: 'none', Viewer: 'none' },
}

export function initialAccessPolicy(): AccessPolicy {
  return structuredClone(defaultPolicy)
}

export function allowedAccessLevels(module: ModuleId, role: Role): readonly AccessLevel[] {
  if (module === 'pengguna' && role === 'Admin') return ['write']
  return editableModules.has(module) ? editableLevels : readOnlyLevels
}

export function isModuleId(module: string): module is ModuleId {
  return moduleIds.some(id => id === module)
}

export function isAccessPolicy(value: unknown): value is AccessPolicy {
  if (!value || typeof value !== 'object') return false
  const candidate = value as AccessPolicy
  return moduleIds.every(module => systemRoleIds.every(role => allowedAccessLevels(module, role).includes(candidate[module]?.[role])))
}

export function restoreAccessPolicy(value: unknown, roles: readonly RoleDefinition[], legacy: boolean): AccessPolicy {
  const policy = isAccessPolicy(value) ? value : initialAccessPolicy()
  if (legacy) {
    for (const role of ['Admin', 'HSE'] as const) {
      if (policy.statistik[role] === 'read') policy.statistik[role] = 'write'
    }
  }
  for (const module of moduleIds) {
    const row = policy[module]
    for (const id of Object.keys(row)) {
      const role = roles.find(entry => entry.id === id)
      if (!role || !allowedAccessLevels(module, role.id).includes(row[role.id] ?? 'none')) delete row[id as CustomRole]
    }
  }
  return policy
}

export function isRolePermissions(values: RolePermissions, role: Role) {
  return !!values && typeof values === 'object' && !Array.isArray(values) && Object.entries(values)
    .every(([module, level]) => isModuleId(module) && allowedAccessLevels(module, role).includes(level))
}

type SessionRole = Role | null | undefined

export function isAdmin(role: SessionRole) { return role === 'Admin' }

export function accessLevel(policy: AccessPolicy, module: ModuleId, role: Role): AccessLevel {
  return policy[module][role] ?? 'none'
}

export function canAccess(role: SessionRole, module: string, policy = defaultPolicy) {
  const id = module.replace(/-detail$/, '')
  if (!role || !isModuleId(id)) return false
  const level = accessLevel(policy, id, role)
  return level === 'read' || level === 'write'
}

export function canManage(role: SessionRole, module: ModuleId, policy = defaultPolicy) {
  return !!role && accessLevel(policy, module, role) === 'write'
}

export function canReview(role: SessionRole, policy = defaultPolicy) { return canAccess(role, 'pelanggaran', policy) }

export function canConfigure(role: SessionRole, policy = defaultPolicy) { return canManage(role, 'pengaturan', policy) }

export function firstAccessibleModule(role: Role, policy: AccessPolicy) {
  return moduleIds.find(module => canAccess(role, module, policy))
}
