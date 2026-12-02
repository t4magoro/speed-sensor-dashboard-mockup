import { createFileRoute } from '@tanstack/react-router'
import { WorkspaceModule } from '../workspace-module'

export const Route = createFileRoute('/_workspace/$module/')({ component: ModuleRoute })

function ModuleRoute() {
  const { module } = Route.useParams()
  const { user } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return <WorkspaceModule module={module} user={user} search={search} setSearch={value => void navigate({ search: value })} />
}
