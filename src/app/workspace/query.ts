import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { repository, type RepositoryCommand } from '@/data/repository'
import type { User } from '@/domain/model'

const workspaceQueryKey = ['workspace'] as const

export const workspaceSnapshot = (user: User) => queryOptions({
  queryKey: [...workspaceQueryKey, user.id, user.role],
  queryFn: () => repository.snapshot(),
})

export function useWorkspaceMutation() {
  const client = useQueryClient()
  const router = useRouter()
  return useMutation({
    mutationFn: (command: RepositoryCommand) => repository.mutate(command),
    async onSuccess(result, command) {
      if (command.type === 'account' || command.type === 'permissions' || command.type === 'update-role') await router.invalidate()
      if (command.type !== 'reset' || repository.session()) await client.invalidateQueries({ queryKey: workspaceQueryKey })
      const inlineFeedback = ['permissions', 'account', 'create-account', 'create-role', 'update-role', 'delete-role']
      if (!inlineFeedback.includes(command.type)) toast.success(result.message)
    },
  })
}

export function useWorkspaceLogout() {
  const client = useQueryClient()
  const router = useRouter()
  return async () => {
    await repository.logout()
    await client.cancelQueries({ queryKey: workspaceQueryKey })
    client.clear()
    await router.navigate({ to: '/login', replace: true })
  }
}

export function useWorkspaceSubscription() {
  const client = useQueryClient()
  const router = useRouter()
  useEffect(() => repository.subscribe(() => {
    void router.invalidate().then(() => {
      if (!repository.session()) client.clear()
      else void client.invalidateQueries({ queryKey: workspaceQueryKey })
    })
  }), [router, client])
}
