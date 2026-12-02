import { allowedAccessLevels, canManage, isAccessPolicy, isAdmin, isModuleId, isRolePermissions, moduleIds } from '@/domain/access'
import { accountAccessSchema, accountEmailSchema, createAccountSchema, DuplicateAccountEmail, isSystemRole, roleDetailsSchema, roleName, systemRoleIds } from '@/domain/accounts'
import { updateReview } from '@/domain/case-review'
import type { User, WorkspaceSnapshot } from '@/domain/model'
import type { MutationResult, RepositoryCommand } from '../contracts'
import { addAudit } from './audit'
import { seedAccounts } from './fixtures'
import { findPoint, saveConfiguration, simulate } from './points'
import { retainedSince } from './snapshot'
import { initialState, persist, readState, requireAccount, setSession } from './storage'

const permissionError = 'Akun ini tidak memiliki izin untuk tindakan tersebut.'

function assertUniqueEmail(accounts: User[], email: string, exceptId?: string) {
  if (accounts.some(account => account.email.toLowerCase() === email && account.id !== exceptId)) throw new DuplicateAccountEmail()
}

function updateRole(data: WorkspaceSnapshot, user: User, time: string, command: Extract<RepositoryCommand, { type: 'create-role' | 'update-role' | 'delete-role' }>) {
  const creating = command.type === 'create-role'
  const id = creating ? `role-${crypto.randomUUID()}` as const : command.id
  if (isSystemRole(id)) throw new Error('Peran bawaan hanya dapat diubah izinnya melalui matriks.')
  const existing = data.roles.find(role => role.id === id)

  if (command.type === 'delete-role') {
    if (!existing) throw new Error('Peran tidak ditemukan.')
    if (data.accounts.some(account => account.role === id)) throw new Error('Peran masih digunakan. Ganti peran pengguna sebelum menghapusnya.')
    data.roles = data.roles.filter(role => role.id !== id)
    for (const module of moduleIds) delete data.permissions[module][id]
    addAudit(data, user, time, 'Peran dihapus', existing.name, 'Peran dan izinnya dihapus.')
    return 'Peran dihapus.'
  }

  if (!creating && !existing) throw new Error('Peran tidak ditemukan.')
  const parsed = roleDetailsSchema.safeParse(command)
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Periksa data peran.')
  const { name, description } = parsed.data
  if (data.roles.some(role => role.id !== id && role.name.toLowerCase() === name.toLowerCase())) throw new Error('Nama peran sudah digunakan.')
  const permissions = command.permissions ?? {}
  if (!isRolePermissions(permissions, id)) throw new Error('Periksa pilihan izin untuk peran ini.')

  const permissionChanges = moduleIds.filter(module => permissions[module] !== undefined && permissions[module] !== (data.permissions[module][id] ?? 'none'))
  for (const module of permissionChanges) data.permissions[module][id] = permissions[module]
  if (existing) {
    const note = [
      existing.name !== name && `Nama berubah dari ${existing.name} ke ${name}.`,
      existing.description !== description && 'Deskripsi diperbarui.',
      permissionChanges.length > 0 && `Izin diperbarui pada ${permissionChanges.length} fitur.`,
    ].filter(Boolean).join(' ')
    if (!note) return 'Data peran sudah sesuai.'
    Object.assign(existing, { name, description })
    addAudit(data, user, time, 'Peran diperbarui', name, note)
    return 'Peran diperbarui.'
  }

  data.roles.push({ id, name, description })
  const note = permissionChanges.length ? `Izin diberikan untuk ${permissionChanges.length} fitur.` : 'Peran dibuat tanpa akses fitur.'
  addAudit(data, user, time, 'Peran ditambahkan', name, note)
  return 'Peran ditambahkan.'
}

export async function mutate(command: RepositoryCommand): Promise<MutationResult> {
  const state = readState()
  const { data } = state
  const user = requireAccount(data)
  const mutationModule = {
    board: 'papan', rules: 'pengaturan', scenario: 'titik', review: 'pelanggaran',
    account: 'pengguna', 'create-account': 'pengguna', permissions: 'pengguna',
    'create-role': 'pengguna', 'update-role': 'pengguna', 'delete-role': 'pengguna', retention: 'retensi', reset: 'retensi',
  } as const
  const module = mutationModule[command.type]
  if (!module || !canManage(user.role, module, data.permissions) || (command.type === 'reset' && !isAdmin(user.role))) throw new Error(permissionError)

  const time = new Date(Date.parse(data.now) + 15_000).toISOString()
  let message: string
  switch (command.type) {
    case 'board':
    case 'rules':
      message = saveConfiguration(data, user, time, command)
      break
    case 'scenario': {
      const point = findPoint(data, command.point)
      if ((command.value === 'online' && point.online) || (command.value === 'offline' && !point.online)) {
        return { message: `${point.name} · ${point.online ? point.radar : 'Offline'}` }
      }
      message = simulate(state, user, point, command.value, time)
      break
    }
    case 'review': {
      const entry = data.cases.find((row) => row.id === command.id && Date.parse(row.time) >= retainedSince(data))
      if (!entry) throw new Error('Kasus tidak ditemukan.')
      message = updateReview(entry, command, user, time)
      break
    }
    case 'account': {
      const account = data.accounts.find(({ id }) => id === command.id)
      if (!account) throw new Error('Akun tidak ditemukan.')
      if (account.id === user.id && (command.role !== 'Admin' || !command.active)) {
        throw new Error('Akun Admin yang sedang digunakan harus tetap aktif sebagai Admin.')
      }
      if (!accountAccessSchema.safeParse(command).success || !data.roles.some(role => role.id === command.role)) throw new Error('Pilih peran dan status akun yang tersedia.')
      const email = accountEmailSchema.safeParse(command.email ?? account.email)
      if (!email.success) throw new Error(email.error.issues[0]?.message ?? 'Masukkan alamat email yang valid.')
      assertUniqueEmail(data.accounts, email.data, account.id)
      const changes = [
        account.role !== command.role && `Peran berubah dari ${roleName(data.roles, account.role)} ke ${roleName(data.roles, command.role)}.`,
        account.active !== command.active && `Akun ${command.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
        account.email !== email.data && `Email berubah dari ${account.email} ke ${email.data}.`,
      ].filter(Boolean).join(' ')
      if (!changes) return { message: 'Data akun sudah sesuai.' }
      addAudit(data, user, time, 'Akses pengguna', account.name, changes)
      account.role = command.role
      account.active = command.active
      account.email = email.data
      message = 'Akun demo diperbarui.'
      break
    }
    case 'create-account': {
      const parsed = createAccountSchema.safeParse(command)
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Periksa data akun.')
      const { name, email, role, active } = parsed.data
      if (!data.roles.some(entry => entry.id === role)) throw new Error('Pilih peran pengguna yang tersedia.')
      assertUniqueEmail(data.accounts, email)
      data.accounts.push({ id: `u-${crypto.randomUUID()}`, name, email, role, active })
      addAudit(data, user, time, 'Pengguna ditambahkan', name, `${email} · ${roleName(data.roles, role)} · ${active ? 'Aktif' : 'Nonaktif'}.`)
      message = 'Akun demo berhasil ditambahkan.'
      break
    }
    case 'permissions': {
      if ('values' in command) {
        if (!isAccessPolicy(command.values)) throw new Error('Periksa pilihan izin untuk setiap peran.')
        for (const module of moduleIds) {
          for (const role of systemRoleIds) data.permissions[module][role] = command.values[module][role]
        }
      } else {
        if (!Array.isArray(command.changes) || !command.changes.every(({ module, role, level }) =>
          isModuleId(module) && isSystemRole(role) && allowedAccessLevels(module, role).includes(level))) {
          throw new Error('Periksa pilihan izin untuk setiap peran.')
        }
        for (const { module, role, level } of command.changes) data.permissions[module][role] = level
      }
      addAudit(data, user, time, 'Izin per fitur', 'Matriks peran', 'Izin akses fitur diperbarui.')
      message = 'Izin per fitur disimpan.'
      break
    }
    case 'create-role':
    case 'update-role':
    case 'delete-role':
      message = updateRole(data, user, time, command)
      break
    case 'retention': {
      const { days, photoDays } = command.values
      if (![days, photoDays].every((value) => Number.isSafeInteger(value) && value > 0)) throw new Error('Isi masa simpan dengan jumlah hari di atas nol.')
      addAudit(data, user, time, 'Retensi', 'Kebijakan data', `Masa simpan data dari ${data.retention.days} ke ${days} hari dan foto dari ${data.retention.photoDays} ke ${photoDays} hari.`)
      data.retention = { days, photoDays }
      message = 'Masa simpan diperbarui.'
      break
    }
    case 'reset':
      persist(initialState())
      if (!seedAccounts.some(account => account.id === user.id && account.role === 'Admin' && account.active)) setSession(null)
      return { message: 'Data simulasi dikembalikan ke kondisi awal.' }
  }

  data.now = time
  persist(state)
  return { message }
}
