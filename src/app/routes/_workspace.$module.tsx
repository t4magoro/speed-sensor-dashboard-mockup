import { createFileRoute, notFound } from '@tanstack/react-router'
import { canAccess } from '@/domain/access'
import { AccessDenied, PageState } from '../page-state'
import { navigationGroups } from '../workspace/navigation'
import { validateWorkspaceSearch } from '../workspace/search'

export const Route = createFileRoute('/_workspace/$module')({
  validateSearch: validateWorkspaceSearch,
  beforeLoad: ({ params, context }) => {
    if (!navigationGroups.some(group => group.pages.some(([id]) => id === params.module))) throw notFound()
    if (!canAccess(context.user.role, params.module, context.permissions)) throw new AccessDenied()
  },
  errorComponent: ({ error, reset }) => error instanceof AccessDenied
    ? <PageState title="403 · Akses ditolak" description="Akun ini tidak memiliki izin untuk membuka modul tersebut." />
    : <PageState title="Modul gagal dimuat" description="Coba buka ulang halaman ini." onRetry={reset} />,
})
