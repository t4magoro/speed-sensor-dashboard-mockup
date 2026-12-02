import type { User, WorkspaceSnapshot } from '@/domain/model'
import type { WorkspaceSearch } from './search'

export type WorkspacePageProps = {
  module: string
  id?: string
  data: WorkspaceSnapshot
  user: User
  search: WorkspaceSearch
  setSearch: (search: WorkspaceSearch) => void
}
