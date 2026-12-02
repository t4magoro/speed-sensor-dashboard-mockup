import { restoreAccessPolicy } from '@/domain/access'
import { restoreRoleDefinitions } from '@/domain/accounts'
import type { RadarStatus, User, WorkspaceSnapshot } from '@/domain/model'
import { demoCaseRevision, extendDemoCases, makeDemoData } from './fixtures'

export interface StoredDemo {
  version: 1
  data: WorkspaceSnapshot
  caseRevision?: number
  nextSample: number
  offlineRadar: Partial<Record<string, RadarStatus>>
}

const dataKey = 'speed-monitoring-demo-v1'
const sessionKey = `${dataKey}-session`
let transientData: StoredDemo | undefined
let transientSession: string | null | undefined

export function initialState(): StoredDemo {
  return { version: 1, data: makeDemoData(), caseRevision: demoCaseRevision, nextSample: 1, offlineRadar: {} }
}

export function persist(state: StoredDemo) {
  try {
    globalThis.localStorage.setItem(dataKey, JSON.stringify(state))
    transientData = undefined
  } catch {
    transientData = structuredClone(state)
  }
}

export function readState(): StoredDemo {
  if (transientData) return structuredClone(transientData)
  try {
    const raw = globalThis.localStorage.getItem(dataKey)
    if (raw) {
      const state = JSON.parse(raw) as StoredDemo | null
      const data = state?.data
      if (state?.version === 1 && data && Number.isFinite(Date.parse(data.now))
        && [data.points, data.accounts, data.records, data.cases, data.audit].every(Array.isArray)
        && data.retention && Number.isFinite(data.retention.days) && Number.isFinite(data.retention.photoDays)
        && Number.isSafeInteger(state.nextSample) && state.offlineRadar) {
        const legacyRoles = !Array.isArray(data.roles)
        data.roles = restoreRoleDefinitions(data.roles)
        data.permissions = restoreAccessPolicy(data.permissions, data.roles, legacyRoles)
        const legacyCases = state.caseRevision !== demoCaseRevision
        if (legacyCases) {
          extendDemoCases(data)
          state.caseRevision = demoCaseRevision
        }
        if (legacyRoles || legacyCases) persist(state)
        return state
      }
    }
  } catch {
    // An unavailable store or damaged fixture can be restored from the seed.
  }
  const state = initialState()
  persist(state)
  return state
}

export function setSession(id: string | null) {
  try {
    if (id) globalThis.sessionStorage.setItem(sessionKey, id)
    else globalThis.sessionStorage.removeItem(sessionKey)
    transientSession = undefined
  } catch {
    transientSession = id
  }
}

export function currentAccount(data: WorkspaceSnapshot): User | null {
  let id = transientSession
  if (id === undefined) {
    try { id = globalThis.sessionStorage.getItem(sessionKey) }
    catch { id = null }
  }
  if (!id) return null
  const user = data.accounts.find((account) => account.id === id && account.active)
  if (!user) setSession(null)
  return user ?? null
}

export function requireAccount(data: WorkspaceSnapshot) {
  const user = currentAccount(data)
  if (!user) throw new Error('Silakan masuk kembali untuk melanjutkan.')
  return user
}

export function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === dataKey || event.key === null) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}
