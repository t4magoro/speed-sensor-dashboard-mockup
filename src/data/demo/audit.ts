import type { User, WorkspaceSnapshot } from '@/domain/model'

export function auditNote(note: string) {
  return note.replace(/\b(batas|toleransi|data|foto) (\d[\d.,]*)\s*(?:->|→)\s*/gi, '$1 dari $2 ke ').replace(/\s*(?:->|→)\s*/g, ' menjadi ')
}

export function addAudit(data: WorkspaceSnapshot, user: User, time: string, action: string, target: string, note: string) {
  data.audit.unshift({ time, actor: user.name, action, target, note })
}
