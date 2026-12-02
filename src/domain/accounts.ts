import { z } from 'zod'
import type { CustomRole, Role, RoleDefinition, SystemRole } from './model'

export const systemRoleIds = ['Admin', 'HSE', 'Viewer'] as const satisfies readonly SystemRole[]

export function isSystemRole(role: Role): role is SystemRole {
  return systemRoleIds.some(id => id === role)
}

const customRoleId = z.custom<CustomRole>(value => typeof value === 'string' && /^role-[0-9a-f-]+$/.test(value))

export function initialRoleDefinitions(): RoleDefinition[] {
  return [
    { id: 'Admin', name: 'Admin', description: 'Mengelola konfigurasi, pengguna, dan akses.' },
    { id: 'HSE', name: 'HSE', description: 'Memantau lalu lintas, meninjau pelanggaran, dan membuat laporan.' },
    { id: 'Viewer', name: 'Viewer', description: 'Melihat data pemantauan.' },
  ]
}

export function roleName(roles: readonly RoleDefinition[], id: Role) {
  return roles.find(role => role.id === id)?.name ?? (isSystemRole(id) ? id : 'Peran tidak tersedia')
}

export const roleDetailsSchema = z.object({
  name: z.string().trim().transform(name => name.replace(/\s+/g, ' ')).pipe(z.string().min(2, 'Isi nama peran, minimal 2 karakter.').max(48, 'Gunakan maksimal 48 karakter untuk nama peran.')),
  description: z.string().trim().max(160, 'Gunakan maksimal 160 karakter untuk deskripsi.'),
})

const storedCustomRoleSchema = roleDetailsSchema.extend({ id: customRoleId })

export function restoreRoleDefinitions(value: unknown): RoleDefinition[] {
  const definitions = initialRoleDefinitions()
  if (!Array.isArray(value)) return definitions

  for (const item of value) {
    const result = storedCustomRoleSchema.safeParse(item)
    if (result.success && !definitions.some(role => role.id === result.data.id || role.name.toLowerCase() === result.data.name.toLowerCase())) {
      definitions.push(result.data)
    }
  }
  return definitions
}

export const accountAccessSchema = z.object({
  role: z.union([z.enum(systemRoleIds), customRoleId], { error: 'Pilih peran pengguna.' }),
  active: z.boolean(),
})

export const accountEmailSchema = z.string().trim().toLowerCase().max(254, 'Email terlalu panjang.').pipe(z.email({ error: 'Masukkan alamat email yang valid.' }))

export const createAccountSchema = accountAccessSchema.extend({
  name: z.string().trim().min(2, 'Isi nama lengkap, minimal 2 karakter.').max(80, 'Gunakan maksimal 80 karakter untuk nama.'),
  email: accountEmailSchema,
})

export class DuplicateAccountEmail extends Error {
  constructor() { super('Email sudah digunakan oleh akun demo lain.') }
}
