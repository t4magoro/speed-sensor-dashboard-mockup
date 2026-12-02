import { LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { allowedAccessLevels, type AccessLevel, type AccessPolicy, type ModuleId } from '@/domain/access'
import { systemRoleIds as roles } from '@/domain/accounts'
import type { SystemRole } from '@/domain/model'
import { cn } from '@/lib/utils'
import { navigationGroups } from '@/app/workspace/navigation'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { SettingsMessage, SettingsSelect, errorMessage } from '../settings-controls'

export const accessLabels: Record<AccessLevel, string> = { none: 'Tanpa akses', read: 'Lihat', write: 'Kelola' }

type PermissionChange = { module: ModuleId; role: SystemRole; level: AccessLevel }

export function PermissionsMatrix({ permissions, editing }: { permissions: AccessPolicy; editing: boolean }) {
  const [mobileRole, setMobileRole] = useState<SystemRole>('Admin')
  const [changes, setChanges] = useState<PermissionChange[]>([])
  const [failure, setFailure] = useState<string>()
  const mutation = useWorkspaceMutation()
  const pendingChanges = changes.filter(({ module, role, level }) => permissions[module][role] !== level)
  const dirty = pendingChanges.length > 0
  const draft = { ...permissions }

  for (const { module, role, level } of pendingChanges) {
    draft[module] = { ...draft[module], [role]: level }
  }

  function setAccess(module: ModuleId, role: SystemRole, level: AccessLevel) {
    setFailure(undefined)
    setChanges(previous => {
      const otherChanges = previous.filter(change => change.module !== module || change.role !== role)
      return level === permissions[module][role] ? otherChanges : [...otherChanges, { module, role, level }]
    })
  }

  function cancel() {
    setChanges([])
    setFailure(undefined)
  }

  async function save() {
    if (!editing || !dirty || mutation.isPending) return
    setFailure(undefined)
    try {
      await mutation.mutateAsync({ type: 'permissions', changes: pendingChanges })
      setChanges([])
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  return <Card className="@container/matrix min-w-0 gap-0 rounded-lg py-0 shadow-none">
    <CardHeader className="gap-1 px-3.5 py-4 sm:px-5">
      <CardTitle><h2 className="text-lg font-semibold">Matriks izin per peran</h2></CardTitle>
      <CardDescription className="leading-relaxed">
        {editing ? 'Bandingkan dan atur izin Admin, HSE, dan Viewer.' : 'Izin per fitur untuk Admin, HSE, dan Viewer.'}
      </CardDescription>
      <div className="mt-2 flex items-center justify-between gap-3 @min-[600px]/matrix:hidden">
        <Label htmlFor="permission-role" className="text-xs">Peran yang ditampilkan</Label>
        <div className="w-36">
          <SettingsSelect id="permission-role" value={mobileRole} onChange={event => setMobileRole(event.target.value as SystemRole)}>
            {roles.map(role => <NativeSelectOption key={role} value={role}>{role}</NativeSelectOption>)}
          </SettingsSelect>
        </div>
      </div>
    </CardHeader>
    <Table aria-label="Matriks izin per peran" className="table-fixed border-t text-xs sm:text-sm">
      <TableHeader className="bg-muted/60">
        <TableRow>
          <TableHead scope="col" className="pl-3.5 sm:pl-5">Fitur</TableHead>
          {roles.map(role => <TableHead scope="col" key={role} className={cn('w-[45%] text-center @min-[600px]/matrix:w-[21%]', role !== mobileRole && 'hidden @min-[600px]/matrix:table-cell')}>{role}</TableHead>)}
        </TableRow>
      </TableHeader>
      {navigationGroups.map(group => <TableBody key={group.label}>
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <th scope="rowgroup" className="px-3.5 py-1.5 text-left text-xs font-medium text-muted-foreground sm:px-5">{group.label}</th>
          {roles.map(role => <TableCell key={role} className={cn('p-0', role !== mobileRole && 'hidden @min-[600px]/matrix:table-cell')} />)}
        </TableRow>
        {group.pages.map(([module, label]) => <TableRow key={module}>
          <th scope="row" className="py-2.5 pr-1 pl-3.5 text-left font-medium sm:pl-5">{label}</th>
          {roles.map(role => {
            const levels = allowedAccessLevels(module, role)
            const level = draft[module][role]
            const locked = levels.length === 1
            return <TableCell key={role} className={cn('px-2.5 py-1.5 text-center sm:px-2', role !== mobileRole && 'hidden @min-[600px]/matrix:table-cell')}>
              {editing && !locked ? <div className="mx-auto max-w-36">
                <SettingsSelect aria-label={`${label} untuk ${role}`} value={level} disabled={mutation.isPending} className={cn('h-9', permissions[module][role] !== level && 'border-primary')}
                  onChange={event => setAccess(module, role, event.target.value as AccessLevel)}>
                  {levels.map(value => <NativeSelectOption key={value} value={value}>{accessLabels[value]}</NativeSelectOption>)}
                </SettingsSelect>
              </div> : <span className="inline-flex items-center gap-1 text-muted-foreground">
                {accessLabels[level]}
                {editing && locked && <><LockKeyhole aria-hidden="true" className="size-3" /><span className="sr-only">Izin tetap</span></>}
              </span>}
            </TableCell>
          })}
        </TableRow>)}
      </TableBody>)}
    </Table>
    {editing && <div className={cn('space-y-2 rounded-b-lg border-t bg-card px-3.5 py-3 sm:px-5', dirty && 'sticky bottom-0 z-10')}>
      {failure && <SettingsMessage error>{failure}</SettingsMessage>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p role="status" className="text-xs text-muted-foreground">{dirty ? 'Perubahan belum disimpan.' : 'Semua izin tersimpan.'}</p>
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!dirty || mutation.isPending} onClick={cancel}>Batal</Button>
          <Button type="button" size="sm" disabled={!dirty || mutation.isPending} onClick={() => { void save() }}>
            {mutation.isPending ? 'Menyimpan…' : 'Simpan izin'}
          </Button>
        </div>
      </div>
    </div>}
  </Card>
}
