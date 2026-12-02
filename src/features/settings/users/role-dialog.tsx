import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { accessLevel, allowedAccessLevels, moduleIds, type AccessLevel, type AccessPolicy, type ModuleId, type RolePermissions } from '@/domain/access'
import { roleDetailsSchema } from '@/domain/accounts'
import type { RoleDefinition } from '@/domain/model'
import { navigationGroups } from '@/app/workspace/navigation'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { accessLabels } from './permissions-matrix'
import { SettingsField, SettingsMessage, SettingsSelect, errorMessage, fieldErrors, fieldInput } from '../settings-controls'

export function RoleDialog({ role, roles, permissions, onClose, onSaved, restoreFocus }: {
  role?: RoleDefinition
  roles: readonly RoleDefinition[]
  permissions: AccessPolicy
  onClose: () => void
  onSaved: (message: string) => void
  restoreFocus: () => void
}) {
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [access, setAccess] = useState<RolePermissions>({})
  const [failure, setFailure] = useState<string>()
  const [nameError, setNameError] = useState<string>()
  const nameInput = useRef<HTMLInputElement>(null)
  const mutation = useWorkspaceMutation()
  const title = role ? 'Ubah peran' : 'Tambah peran'
  const baseline = (module: ModuleId) => role ? accessLevel(permissions, module, role.id) : 'none'
  const levelFor = (module: ModuleId) => access[module] ?? baseline(module)
  const count = moduleIds.filter(module => levelFor(module) !== 'none').length

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending) return
    setFailure(undefined)
    const parsed = roleDetailsSchema.safeParse({ name, description })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      if (issue?.path[0] === 'name') {
        setNameError(issue.message)
        nameInput.current?.focus()
      } else setFailure(issue?.message ?? 'Periksa data peran.')
      return
    }
    if (roles.some(entry => entry.id !== role?.id && entry.name.toLowerCase() === parsed.data.name.toLowerCase())) {
      setNameError('Nama peran sudah digunakan.')
      nameInput.current?.focus()
      return
    }
    setNameError(undefined)
    try {
      const result = await mutation.mutateAsync(role
        ? { type: 'update-role', id: role.id, ...parsed.data, permissions: access }
        : { type: 'create-role', ...parsed.data, permissions: access })
      onSaved(result.message)
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !mutation.isPending) onClose() }}>
    <DialogContent showCloseButton={!mutation.isPending}
      className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden bg-card p-0 sm:max-w-xl"
      onEscapeKeyDown={event => { if (mutation.isPending) event.preventDefault() }}
      onPointerDownOutside={event => { if (mutation.isPending) event.preventDefault() }}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
      <DialogHeader className="border-b px-4 py-4 pr-10 text-left sm:px-6 sm:pr-10">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{role ? 'Perubahan izin berlaku untuk semua akun yang memakai peran ini.' : 'Pilih fitur yang dapat diakses oleh pengguna dengan peran ini.'}</DialogDescription>
      </DialogHeader>
      <form noValidate className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]" onSubmit={event => { void submit(event) }}>
        <ScrollArea className="min-h-0" viewportProps={{ className: 'overscroll-contain' }}>
          <fieldset disabled={mutation.isPending} className="grid min-w-0 gap-4 px-4 py-4 sm:px-6">
            <SettingsField label="Nama peran" id="role-name" errors={[nameError]}>
              <Input id="role-name" ref={nameInput} className={fieldInput} value={name} required minLength={2} maxLength={48} autoComplete="off"
                onChange={event => { setName(event.target.value); setNameError(undefined) }} {...fieldErrors('role-name', [nameError])} />
            </SettingsField>
            <SettingsField label="Deskripsi (opsional)" id="role-description">
              <Textarea id="role-description" className="min-h-16 resize-y border-input-outline bg-background text-base shadow-none sm:text-sm" rows={2} maxLength={160}
                value={description} onChange={event => setDescription(event.target.value)} />
            </SettingsField>
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-4">
                <h3 className="text-sm font-semibold">Izin per fitur</h3>
                <p className="text-xs text-muted-foreground" role="status">{count} dari {moduleIds.length} fitur dapat diakses</p>
              </div>
              {navigationGroups.map(group => <fieldset key={group.label} className="min-w-0 rounded-md border px-3 pb-1">
                <legend className="px-1 text-xs font-semibold text-muted-foreground">{group.label}</legend>
                <div className="divide-y">{group.pages.map(([module, label]) => <div key={module} className="grid grid-cols-[minmax(0,1fr)_minmax(7.5rem,0.7fr)] items-center gap-2 py-2">
                  <label htmlFor={`role-access-${module}`} className="text-xs font-medium sm:text-sm">{label}</label>
                  <SettingsSelect id={`role-access-${module}`} value={levelFor(module)} onChange={event => {
                    const level = event.target.value as AccessLevel
                    setAccess(previous => {
                      const next = { ...previous, [module]: level }
                      if (level === baseline(module)) delete next[module]
                      return next
                    })
                  }}>
                    {allowedAccessLevels(module, role?.id ?? 'role-new').map(level => <NativeSelectOption key={level} value={level}>{accessLabels[level]}</NativeSelectOption>)}
                  </SettingsSelect>
                </div>)}</div>
              </fieldset>)}
            </div>
          </fieldset>
        </ScrollArea>
        <div className="space-y-2 border-t px-4 py-3 sm:px-6">
          {failure && <SettingsMessage error>{failure}</SettingsMessage>}
          <DialogFooter className="flex-row justify-end">
            <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>Batal</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Menyimpan…' : role ? 'Simpan peran' : 'Buat peran'}</Button>
          </DialogFooter>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
