import { roleName } from '@/domain/accounts'
import type { User } from '@/domain/model'
import type { Repository } from '../contracts'
import { mutate } from './commands'
import { demoPassword } from './credentials'
import { seedAccounts } from './fixtures'
import { scopedSnapshot } from './snapshot'
import { currentAccount, readState, requireAccount, setSession, subscribe } from './storage'

const credentialError = 'Email atau kata sandi salah.'
const presetAccountIds = new Set(seedAccounts.map(({ id }) => id))

export const demoRepository: Repository = {
  session(): User | null {
    return currentAccount(readState().data)
  },

  workspaceAccess() {
    const { data } = readState()
    const user = currentAccount(data)
    return { user, permissions: data.permissions, roleName: user ? roleName(data.roles, user.role) : '' }
  },

  subscribe,

  accounts() {
    const { accounts, roles } = readState().data
    return accounts.filter(({ id, active }) => active && presetAccountIds.has(id))
      .map(account => ({ ...account, roleName: roleName(roles, account.role) }))
  },

  async login(email: string, password: string): Promise<User> {
    const user = readState().data.accounts.find((account) => account.active && account.email === email.trim().toLowerCase())
    if (!user || password !== demoPassword) throw new Error(credentialError)
    setSession(user.id)
    return user
  },

  logout(): void {
    setSession(null)
  },

  async snapshot() {
    const { data } = readState()
    return scopedSnapshot(data, requireAccount(data).role)
  },

  mutate,
}
