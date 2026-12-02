import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Archive, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { canAccess, canManage, isAdmin } from '@/domain/access'
import { num, type Retention } from '@/domain/model'
import { repository } from '@/data/repository'
import { useWorkspaceLogout, useWorkspaceMutation } from '@/app/workspace/query'
import type { WorkspacePageProps } from '@/app/workspace/types'
import {
  ConfirmSettings, SettingsField, SettingsLink, SettingsMessage, SettingsReadOnly, errorMessage, fieldErrors,
  fieldInput, formActions, formGrid, heading, helpText, splitLayout,
} from '../settings-controls'
import { retentionFormSchema } from '../settings-validation'

function toDraft(retention: Retention) {
  return { days: String(retention.days), photoDays: String(retention.photoDays) }
}

export function RetentionPage({ data, user }: WorkspacePageProps) {
  const editing = canManage(user.role, 'retensi', data.permissions)
  const canReset = editing && isAdmin(user.role)
  const [resetOpen, setResetOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const mutation = useWorkspaceMutation()
  const logout = useWorkspaceLogout()
  const policy = data.retention
  const form = useForm({
    defaultValues: toDraft(policy),
    validators: { onSubmit: retentionFormSchema },
    onSubmit: async ({ value }) => {
      if (!editing) return
      setNotice('')
      setFailure('')
      try {
        await mutation.mutateAsync({ type: 'retention', values: { days: Number(value.days), photoDays: Number(value.photoDays) } })
        form.reset(value)
        setNotice('Masa simpan diperbarui.')
      } catch (error) {
        setFailure(errorMessage(error))
      }
    },
  })

  async function resetDemo() {
    if (!canReset || mutation.isPending) return
    setNotice('')
    setFailure('')
    try {
      await mutation.mutateAsync({ type: 'reset' })
      if (!repository.session()) {
        await logout()
        return
      }
      form.reset()
      setResetOpen(false)
      setNotice('Data demo dipulihkan.')
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  const renderDays = (name: keyof Retention, label: string) => (
    <form.Field name={name} children={field => {
      const id = `retention-${name}`
      const errors = field.state.meta.errors
      return (
        <SettingsField id={id} label={label} errors={errors}>
          <Input id={id} type="number" min={1} {...fieldErrors(id, errors)} className={fieldInput} value={field.state.value} onBlur={field.handleBlur} onChange={event => field.handleChange(event.target.value)} />
        </SettingsField>
      )
    }} />
  )

  return (
    <div className="grid min-w-0 gap-4">
      {notice && <SettingsMessage>{notice}</SettingsMessage>}
      <div className={splitLayout}>
        <Card className="rounded-lg p-4 shadow-none sm:p-5 lg:p-[22px]">
          <form noValidate className="grid min-w-0 gap-4" onSubmit={event => {
            event.preventDefault()
            void form.handleSubmit()
          }}>
            <h2 className={heading}>Masa simpan</h2>
            <fieldset className={formGrid} disabled={!editing || mutation.isPending}>
              {renderDays('days', 'Data kendaraan (hari)')}
              {renderDays('photoDays', 'Foto pelanggaran (hari)')}
            </fieldset>
            {!resetOpen && failure && <SettingsMessage error>{failure}</SettingsMessage>}
            {!editing && <SettingsReadOnly>Masa simpan yang ditampilkan adalah kebijakan aktif.</SettingsReadOnly>}
            {(editing || canAccess(user.role, 'audit', data.permissions)) && <div className={formActions}>
              {editing && <Button type="submit" className="h-10 sm:h-9" disabled={mutation.isPending}>{mutation.isPending && !resetOpen ? 'Menyimpan…' : 'Simpan retensi'}</Button>}
              {canAccess(user.role, 'audit', data.permissions) && <SettingsLink module="audit" search={{ target: 'Kebijakan data' }}>Lihat riwayat</SettingsLink>}
            </div>}
          </form>
        </Card>
        <Card className="grid gap-4 rounded-lg bg-muted/65 p-4 shadow-none sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-card text-primary"><Archive className="size-4" aria-hidden="true" /></span>
            <h2 className={heading}>Kebijakan aktif</h2>
          </div>
          <dl className="grid gap-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3"><dt className="text-muted-foreground">Data kendaraan</dt><dd className="font-semibold tabular-nums">{num(policy.days)} hari</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3"><dt className="text-muted-foreground">Foto pelanggaran</dt><dd className="font-semibold tabular-nums">{num(policy.photoDays)} hari</dd></div>
          </dl>
          <p className={helpText}>Foto ditandai kedaluwarsa setelah masa simpan berakhir. Detail kasus tersedia selama data kendaraan tersimpan.</p>
        </Card>
      </div>
      {canReset && <Card className="flex flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg p-4 shadow-none sm:p-5">
        <div>
          <h2 className="text-sm font-semibold">Data demo</h2>
          <p className={helpText}>Kembalikan akun, pengaturan, kasus, dan riwayat ke data awal.</p>
        </div>
        <Button type="button" variant="outline" className="h-10 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-9" disabled={mutation.isPending} onClick={() => {
          setFailure('')
          setResetOpen(true)
        }}><RotateCcw aria-hidden="true" /> Pulihkan data demo</Button>
      </Card>}
      {canReset && resetOpen && (
        <ConfirmSettings title="Pulihkan data demo?" description="Perubahan akun, pengaturan, retensi, kasus, dan riwayat akan diganti dengan data awal."
          action="Pulihkan data" pending={mutation.isPending} error={failure} destructive onCancel={() => setResetOpen(false)} onConfirm={() => void resetDemo()} />
      )}
    </div>
  )
}
