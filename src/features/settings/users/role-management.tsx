import { LockKeyhole, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { canAccess, moduleIds, type AccessPolicy } from '@/domain/access'
import { isSystemRole } from '@/domain/accounts'
import { num, type RoleDefinition, type User } from '@/domain/model'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { RoleDialog } from './role-dialog'
import { ConfirmSettings, errorMessage } from '../settings-controls'

export function RoleManagement({ roles, accounts, permissions, editing }: {
  roles: readonly RoleDefinition[]
  accounts: readonly User[]
  permissions: AccessPolicy
  editing: boolean
}) {
  const [editor, setEditor] = useState<{ trigger: HTMLButtonElement; role?: RoleDefinition }>()
  const [removal, setRemoval] = useState<RoleDefinition>()
  const [failure, setFailure] = useState<string>()
  const [notice, setNotice] = useState('')
  const addButton = useRef<HTMLButtonElement>(null)
  const mutation = useWorkspaceMutation()

  async function removeRole(role: RoleDefinition) {
    setFailure(undefined)
    try {
      const result = await mutation.mutateAsync({ type: 'delete-role', id: role.id })
      setNotice(result.message)
      setRemoval(undefined)
      requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }))
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  return <Card className="min-w-0 gap-0 rounded-lg py-0 shadow-none">
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 py-4 sm:px-5">
      <div className="grid gap-1">
        <CardTitle><h2 className="text-lg font-semibold">Peran pengguna</h2></CardTitle>
        {notice && <p role="status" className="text-xs text-primary">{notice}</p>}
      </div>
      {editing && <Button ref={addButton} type="button" size="sm" className="min-h-9" onClick={event => { setNotice(''); setEditor({ trigger: event.currentTarget }) }}>
        <Plus aria-hidden="true" /> Tambah peran
      </Button>}
    </CardHeader>
    <ul aria-label="Daftar peran" className="divide-y border-t">
      {roles.map(role => {
        const system = isSystemRole(role.id)
        const assigned = accounts.filter(account => account.role === role.id).length
        const enabled = moduleIds.filter(module => canAccess(role.id, module, permissions)).length
        return <li key={role.id} className="grid min-w-0 gap-x-4 gap-y-2 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem] sm:items-center sm:px-5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="min-w-0 text-sm font-semibold wrap-anywhere">{role.name}</h3>
              {system && <Badge variant="secondary"><LockKeyhole aria-hidden="true" /> Bawaan</Badge>}
            </div>
            {role.description && <p className="text-xs wrap-anywhere text-muted-foreground">{role.description}</p>}
          </div>
          <div className="text-xs text-muted-foreground">
            <p className="tabular-nums">{num(assigned)} akun · {num(enabled)} fitur</p>
            {editing && !system && assigned > 0 && <p className="mt-1">Pindahkan akun untuk menghapus peran.</p>}
          </div>
          {editing && !system && <div className="flex items-center gap-1 sm:justify-end">
            <Button type="button" size="sm" variant="ghost" className="min-h-9" aria-label={`Ubah peran ${role.name}`} onClick={event => { setNotice(''); setEditor({ role, trigger: event.currentTarget }) }}>
              <Pencil aria-hidden="true" /> Ubah peran
            </Button>
            <Button type="button" size="icon" variant="ghost" className="size-9 text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Hapus peran ${role.name}`} disabled={assigned > 0}
              onClick={() => { setNotice(''); setFailure(undefined); setRemoval(role) }}>
              <Trash2 aria-hidden="true" />
            </Button>
          </div>}
        </li>
      })}
    </ul>
    {editing && editor && <RoleDialog role={editor.role} roles={roles} permissions={permissions} onClose={() => setEditor(undefined)} onSaved={message => {
      setNotice(message)
      setEditor(undefined)
    }} restoreFocus={() => {
      const target = editor.trigger.isConnected ? editor.trigger : addButton.current
      target?.focus({ preventScroll: true })
    }} />}
    {editing && removal && <ConfirmSettings destructive title="Hapus peran" description={`Peran “${removal.name}” dan semua izinnya akan dihapus.`}
      action="Hapus peran" error={failure} pending={mutation.isPending} onCancel={() => setRemoval(undefined)} onConfirm={() => { void removeRole(removal) }} />}
  </Card>
}
