import { initialAccessPolicy } from '@/domain/access'
import type { Detection, User, Violation, WorkspaceSnapshot } from '@/domain/model'
import type { Repository, WorkspaceAccess } from './contracts'
import { seedAccounts } from './demo/fixtures'

// Same-domain JSON calls to Laravel. Login is a session cookie; Laravel's XSRF-TOKEN cookie goes back as a header,
// which is how it tells this page apart from another site posting to it.

// `since`: oldest case kept (retention). `recordsSince`: oldest pass sent (a shorter window, see Workspace.php).
type Delta = WorkspaceSnapshot & { cursor: string; full: boolean; since: string; recordsSince: string; access: WorkspaceAccess }

const signedOut = (): WorkspaceAccess => ({ user: null, permissions: initialAccessPolicy(), roleName: '' })
const refreshMs = 5_000 // how often an open page asks for new passes, cases and device status
let access = signedOut()
// Passes and cases sent so far: each refresh asks only for what came in or changed after `cursor`.
let cache: Pick<Delta, 'cursor' | 'records' | 'cases'> | undefined
const listeners = new Set<() => void>()
// Login and logout abort what the old session still has on its way: a late reply would sign the page back in
// (and its cookies would replace the new session's, so the next login fails with 419).
let inFlight = new AbortController()
function newSession() {
  inFlight.abort()
  inFlight = new AbortController()
}

function xsrfToken() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function setAccess(next: WorkspaceAccess) {
  access = next.user ? next : signedOut()
  if (!access.user) cache = undefined
}

async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrfToken(), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: inFlight.signal,
  })
  const data = await response.json().catch(() => ({}))
  if (response.status === 401 || response.status === 419) { // session ended: the workspace route sends us to /login
    const wasSignedIn = !!access.user
    setAccess(signedOut())
    if (wasSignedIn) listeners.forEach(listener => listener())
    throw new Error('Silakan masuk kembali untuk melanjutkan.')
  }
  if (!response.ok) throw new Error(data.message ?? `Permintaan gagal (HTTP ${response.status}).`)
  return data as T
}

const newestFirst = <T extends { time: string }>(left: T, right: T) => right.time.localeCompare(left.time)

/** Called once before the app renders, because the router asks `workspaceAccess()` synchronously. */
export async function restoreSession() {
  setAccess(await api<WorkspaceAccess>('/me').catch(signedOut))
}

export const apiRepository: Repository = {
  session: () => access.user,
  workspaceAccess: () => access,

  subscribe(listener) {
    listeners.add(listener)
    const timer = setInterval(listener, refreshMs)
    return () => {
      listeners.delete(listener)
      clearInterval(timer)
    }
  },

  // The preset buttons on the login page: the seeded demo accounts.
  accounts: () => seedAccounts.map(account => ({ ...account, roleName: account.role })),

  async login(email, password): Promise<User> {
    newSession()
    await api('/csrf-cookie')
    const next = await api<WorkspaceAccess>('/login', { email, password })
    setAccess(next)
    cache = undefined
    return access.user!
  },

  async logout() {
    newSession()
    setAccess(signedOut())
    await api('/logout', {}).catch(() => {})
  },

  async snapshot() {
    const { cursor, full, since, recordsSince, access: next, ...data } = await api<Delta>(`/snapshot?cursor=${encodeURIComponent(cache?.cursor ?? '')}`)
    setAccess(next)
    const known = full || !cache ? { records: [], cases: [] } : cache
    // By id: a poll and a refetch after a button can run at once from the same cursor and bring the same rows.
    const merge = <T extends { id: string; time: string }>(old: T[], fresh: T[], oldest: string) =>
      [...new Map([...old, ...fresh].map(row => [row.id, row])).values()].filter(row => row.time >= oldest).sort(newestFirst)
    const records: Detection[] = merge(known.records, data.records, recordsSince)
    const cases: Violation[] = merge(known.cases, data.cases, since)
    cache = { cursor, records, cases }
    return { ...data, records, cases }
  },

  async mutate(command) {
    const { message, access: next } = await api<{ message: string; access: WorkspaceAccess }>('/commands', command)
    setAccess(next)
    return { message }
  },
}
