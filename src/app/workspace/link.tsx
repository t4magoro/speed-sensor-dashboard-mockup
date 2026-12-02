import { Link } from '@tanstack/react-router'
import { createContext, useContext, type ReactNode } from 'react'
import { canAccess, firstAccessibleModule, type AccessPolicy } from '@/domain/access'
import type { User } from '@/domain/model'
import type { WorkspaceSearch } from './search'

type PageLinkProps = {
  module: string
  id?: string
  search?: WorkspaceSearch
  children: ReactNode
  className?: string
  title?: string
  'aria-label'?: string
  'aria-current'?: 'page'
  onClick?: () => void
}

const AccessContext = createContext<{ user: User; permissions: AccessPolicy } | null>(null)
export const WorkspaceAccessProvider = AccessContext.Provider

export function useWorkspaceHome() {
  const access = useContext(AccessContext)
  return access ? firstAccessibleModule(access.user.role, access.permissions) : 'ringkasan'
}

export function PageLink({ module, id, search, ...props }: PageLinkProps) {
  const access = useContext(AccessContext)
  if (access && !canAccess(access.user.role, module, access.permissions)) return null
  return id
    ? <Link to="/$module/$itemId" params={{ module, itemId: id }} search={search ?? {}} {...props} />
    : <Link to="/$module" params={{ module }} search={search ?? {}} {...props} />
}
