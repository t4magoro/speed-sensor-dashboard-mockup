import { createFileRoute, redirect } from '@tanstack/react-router'
import { repository } from '@/data/repository'
import { firstAccessibleModule } from '@/domain/access'

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    const { user, permissions } = repository.workspaceAccess()
    if (!user) throw redirect({ to: '/login', replace: true })
    throw redirect({ to: '/$module', params: { module: firstAccessibleModule(user.role, permissions) ?? 'ringkasan' }, replace: true })
  },
})
