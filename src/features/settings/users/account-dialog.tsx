import { useEffect, useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldDescription, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelectOption } from '@/components/ui/native-select'
import { createAccountSchema, DuplicateAccountEmail } from '@/domain/accounts'
import { demoPassword } from '@/data/demo/credentials'
import type { Role, RoleDefinition, User } from '@/domain/model'
import { cn } from '@/lib/utils'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { SettingsField, SettingsMessage, SettingsSelect, errorMessage, fieldErrors, fieldInput } from '../settings-controls'

export function AccountDialog({ account, current, roles, onClose, onSaved, restoreFocus }: {
  account?: User
  current: boolean
  roles: readonly RoleDefinition[]
  onClose: () => void
  onSaved: (message: string) => void
  restoreFocus: () => void
}) {
  const [failure, setFailure] = useState<{ message: string; field?: 'email' } | null>(null)
  const emailInput = useRef<HTMLInputElement>(null)
  const mutation = useWorkspaceMutation()
  const title = account ? 'Ubah akses pengguna' : 'Tambah pengguna'
  const form = useForm({
    defaultValues: { name: account?.name ?? '', email: account?.email ?? '', role: account?.role ?? 'Viewer', active: account?.active ?? true },
    validators: { onSubmit: createAccountSchema },
    onSubmit: async ({ value }) => {
      setFailure(null)
      try {
        const result = await mutation.mutateAsync(account
          ? { type: 'account', id: account.id, role: value.role, active: value.active, email: value.email }
          : { type: 'create-account', ...value })
        onSaved(result.message)
      } catch (error) {
        if (error instanceof DuplicateAccountEmail) {
          setFailure({ message: error.message, field: 'email' })
        } else {
          setFailure({ message: errorMessage(error) })
        }
      }
    },
  })

  useEffect(() => {
    if (failure?.field === 'email' && !mutation.isPending) emailInput.current?.focus()
  }, [failure, mutation.isPending])

  function requestClose() {
    if (!mutation.isPending) onClose()
  }

  return <Dialog open onOpenChange={open => { if (!open) requestClose() }}>
    <DialogContent scrollable showCloseButton={!mutation.isPending} className="bg-card sm:max-w-md"
      onEscapeKeyDown={event => { if (mutation.isPending) event.preventDefault() }}
      onPointerDownOutside={event => { if (mutation.isPending) event.preventDefault() }}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
      <DialogHeader className="pr-7 text-left">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="wrap-anywhere">{account?.name ?? 'Tambahkan identitas dan peran untuk akun demo.'}</DialogDescription>
      </DialogHeader>
      <form noValidate aria-label={title} className="grid gap-4" onSubmit={event => { event.preventDefault(); void form.handleSubmit() }}>
        <FieldSet className="grid min-w-0 gap-3.5" disabled={mutation.isPending}>
          {!account && <form.Field name="name" children={field => (
              <SettingsField id="account-name" label="Nama lengkap" errors={field.state.meta.errors}>
                <Input id="account-name" name="name" autoComplete="off" required maxLength={80} className={cn(fieldInput, 'text-base sm:text-[13px]')}
                  value={field.state.value} onBlur={field.handleBlur} onChange={event => field.handleChange(event.target.value)} {...fieldErrors('account-name', field.state.meta.errors)} />
              </SettingsField>
          )} />}
          <form.Field name="email" children={field => {
            const errors = failure?.field ? [...field.state.meta.errors, failure.message] : field.state.meta.errors
            return <SettingsField id="account-email" label="Email" errors={errors}>
              <Input ref={emailInput} id="account-email" name="email" type="email" autoComplete="off" required maxLength={254} className={cn(fieldInput, 'text-base sm:text-[13px]')}
                value={field.state.value} onBlur={field.handleBlur} onChange={event => {
                  if (failure?.field) setFailure(null)
                  field.handleChange(event.target.value)
                }} {...fieldErrors('account-email', errors)} />
            </SettingsField>
          }} />
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,0.5fr)] items-start gap-3">
            <form.Field name="role" children={field => (
              <SettingsField id="account-role" label="Peran" errors={field.state.meta.errors}>
                <SettingsSelect id="account-role" value={field.state.value} disabled={current} aria-describedby="account-access-description"
                  onChange={event => field.handleChange(event.target.value as Role)}>
                  {roles.map(role => <NativeSelectOption key={role.id} value={role.id}>{role.name}</NativeSelectOption>)}
                </SettingsSelect>
              </SettingsField>
            )} />
            <form.Field name="active" children={field => (
              <SettingsField id="account-status" label="Status" errors={field.state.meta.errors}>
                <SettingsSelect id="account-status" value={field.state.value ? 'yes' : 'no'} disabled={current}
                  aria-describedby={current ? 'account-access-description' : undefined} onChange={event => field.handleChange(event.target.value === 'yes')}>
                  <NativeSelectOption value="yes">Aktif</NativeSelectOption><NativeSelectOption value="no">Nonaktif</NativeSelectOption>
                </SettingsSelect>
              </SettingsField>
            )} />
            <FieldDescription id="account-access-description" className="col-span-2 text-xs">
              {current ? 'Peran dan status akun Anda terkunci selama Anda masuk.' : <form.Subscribe selector={state => state.values.role}>
                {role => roles.find(option => option.id === role)?.description || 'Peran menentukan fitur yang bisa diakses.'}
              </form.Subscribe>}
            </FieldDescription>
          </div>
          {!account && <FieldDescription className="border-t pt-2 text-xs">Kata sandi akun aktif adalah <code className="font-semibold text-foreground">{demoPassword}</code>.</FieldDescription>}
        </FieldSet>
        {failure && !failure.field && <SettingsMessage error>{failure.message}</SettingsMessage>}
        <DialogFooter className="flex-row justify-end">
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={requestClose}>Batal</Button>
          <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Menyimpan…' : account ? 'Simpan akses' : 'Buat akun'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
