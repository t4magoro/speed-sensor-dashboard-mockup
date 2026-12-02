import { canManage } from '@/domain/access'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { AccountsPage } from './users/accounts-page'
import { AuditPage } from './maintenance/audit-page'
import { BoardEditor } from './devices/board-editor'
import { RetentionPage } from './maintenance/retention-page'
import { RulesEditor } from './devices/point-rules-editor'
import { PointSettingsPanel } from './devices/point-settings-panel'
import { SettingsMessage } from './settings-controls'

export function SettingsPage(props: WorkspacePageProps) {
  const { data, module, search, setSearch, user } = props
  if (module === 'pengguna') return <AccountsPage {...props} />
  if (module === 'retensi') return <RetentionPage key={`${user.role}:${canManage(user.role, 'retensi', data.permissions)}`} {...props} />
  if (module === 'audit') return <AuditPage key={search.target ?? ''} {...props} />

  const point = data.points.find(item => item.id === search.point) ?? data.points[0]
  if (!point) return <SettingsMessage>Belum ada titik pantau.</SettingsMessage>

  const board = module === 'papan'
  const editing = canManage(user.role, board ? 'papan' : 'pengaturan', data.permissions)
  const editorKey = `${user.role}:${editing}`

  return (
    <PointSettingsPanel key={`${module}:${point.id}`} points={data.points} point={point} showPending={editing} onSelect={id => setSearch({ ...search, point: id })}>
      {board
        ? <BoardEditor key={editorKey} point={point} role={user.role} permissions={data.permissions} editing={editing} />
        : <RulesEditor key={editorKey} point={point} role={user.role} permissions={data.permissions} editing={editing} />}
    </PointSettingsPanel>
  )
}
