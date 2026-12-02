import type { AccessLevel, AccessPolicy, ModuleId, RolePermissions } from '@/domain/access'
import type { ReviewCommand } from '@/domain/case-review'
import type { PointConfig, Retention, Role, SystemRole, User, WorkspaceSnapshot } from '@/domain/model'

export type ScenarioValue = 'offline' | 'online' | 'fault' | 'idle' | 'normal'
type SystemPermissionChange = { module: ModuleId; role: SystemRole; level: AccessLevel }

export type RepositoryCommand =
  | { type: 'board'; point: string; values: Partial<PointConfig> }
  | { type: 'rules'; point: string; values: Partial<PointConfig> }
  | { type: 'scenario'; point: string; value: ScenarioValue }
  | ReviewCommand
  | { type: 'account'; id: string; role: Role; active: boolean; email?: string }
  | { type: 'create-account'; name: string; email: string; role: Role; active: boolean }
  | { type: 'permissions'; values: AccessPolicy }
  | { type: 'permissions'; changes: SystemPermissionChange[] }
  | { type: 'create-role'; name: string; description: string; permissions?: RolePermissions }
  | { type: 'update-role'; id: Role; name: string; description: string; permissions?: RolePermissions }
  | { type: 'delete-role'; id: Role }
  | { type: 'retention'; values: Retention }
  | { type: 'reset' }

export interface WorkspaceAccess {
  user: User | null
  permissions: AccessPolicy
  roleName: string
}

export type SignInAccount = User & { roleName: string }

export interface MutationResult {
  message: string
}

export interface Repository {
  session(): User | null
  workspaceAccess(): WorkspaceAccess
  subscribe(listener: () => void): () => void
  accounts(): SignInAccount[]
  login(email: string, password: string): Promise<User>
  logout(): Promise<void>
  snapshot(): Promise<WorkspaceSnapshot>
  mutate(command: RepositoryCommand): Promise<MutationResult>
}
