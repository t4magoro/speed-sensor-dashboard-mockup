import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { repository } from '@/data/repository'
import { AppShell } from '../app-shell'
import { WorkspaceAccessProvider } from '../workspace/link'
import { useWorkspaceSubscription } from '../workspace/query'

export const Route = createFileRoute('/_workspace')({
  beforeLoad: ({ location }) => {
    const { user, permissions, roleName } = repository.workspaceAccess()
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href }, replace: true })
    return { user, permissions, roleName }
  },
  component: WorkspaceRoute,
})

function WorkspaceRoute() {
  const { user, permissions, roleName } = Route.useRouteContext()
  useWorkspaceSubscription()

  return <WorkspaceAccessProvider value={{ user, permissions }}><AppShell user={user} roleName={roleName} permissions={permissions}><Outlet /></AppShell></WorkspaceAccessProvider>
}
