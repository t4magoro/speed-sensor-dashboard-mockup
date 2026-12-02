import { createFileRoute, redirect } from '@tanstack/react-router'
import { repository } from '@/data/repository'
import { firstAccessibleModule } from '@/domain/access'
import { LoginPage } from '@/features/auth/login-page'

export const Route = createFileRoute('/login')({
  validateSearch: (value: Record<string, unknown>): { redirect?: string } => ({ redirect: typeof value.redirect === 'string' ? value.redirect : undefined }),
  beforeLoad: () => {
    const { user, permissions } = repository.workspaceAccess()
    if (user) throw redirect({ to: '/$module', params: { module: firstAccessibleModule(user.role, permissions) ?? 'ringkasan' }, replace: true })
  },
  component: LoginRoute,
})

function LoginRoute() {
  return <LoginPage returnTo={Route.useSearch().redirect} />
}
