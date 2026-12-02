import { createFileRoute, notFound } from '@tanstack/react-router'
import { WorkspaceModule } from '../workspace-module'

export const Route = createFileRoute('/_workspace/$module/$itemId')({
  beforeLoad: ({ params }) => {
    if (!['titik', 'log', 'pelanggaran'].includes(params.module)) throw notFound()
  },
  component: DetailRoute,
})

function DetailRoute() {
  const { module, itemId } = Route.useParams()
  const { user } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return <WorkspaceModule module={module} id={itemId} user={user} search={search} setSearch={value => void navigate({ search: value })} />
}
