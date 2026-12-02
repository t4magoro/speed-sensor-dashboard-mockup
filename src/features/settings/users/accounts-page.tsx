import { Pencil, Search, UserPlus, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { canManage } from '@/domain/access'
import { roleName } from '@/domain/accounts'
import { num, type User } from '@/domain/model'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { AccountDialog } from './account-dialog'
import { PermissionsMatrix } from './permissions-matrix'
import { RoleManagement } from './role-management'

function AccountIdentity({ account, current }: { account: User; current: boolean }) {
  const initials = account.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  return <div className="flex min-w-0 items-center gap-2.5">
    <Avatar aria-hidden="true" className="hidden rounded-md sm:inline-flex">
      <AvatarFallback className="rounded-md bg-accent text-xs font-semibold text-accent-foreground">{initials}</AvatarFallback>
    </Avatar>
    <div className="grid min-w-0 gap-0.5 whitespace-normal wrap-anywhere">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <strong className="font-semibold">{account.name}</strong>
        {current && <small className="text-xs text-muted-foreground">Akun Anda</small>}
      </div>
      <span className="text-xs text-muted-foreground">{account.email}</span>
    </div>
  </div>
}

export function AccountsPage({ data, user }: WorkspacePageProps) {
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [dialog, setDialog] = useState<{ trigger: HTMLButtonElement; account?: User } | null>(null)
  const editing = canManage(user.role, 'pengguna', data.permissions)
  const query = search.trim().toLowerCase()
  const accounts = data.accounts.filter(account => account.name.toLowerCase().includes(query) || account.email.toLowerCase().includes(query))
  const active = data.accounts.filter(account => account.active).length

  return <div className="grid min-w-0 gap-4">
    <Card className="min-w-0 gap-0 rounded-lg py-0 shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 py-4 sm:px-5">
        <div className="grid gap-1">
          <CardTitle><h2 className="text-lg font-semibold">Akun pengguna</h2></CardTitle>
          <CardDescription>{num(data.accounts.length)} akun · {num(active)} aktif</CardDescription>
          {notice && <p role="status" className="text-xs text-primary">{notice}</p>}
        </div>
        {editing && <Button type="button" size="sm" className="min-h-9" onClick={event => {
          setNotice('')
          setDialog({ trigger: event.currentTarget })
        }}>
          <UserPlus aria-hidden="true" /> Tambah pengguna
        </Button>}
      </CardHeader>

      <div className="px-3.5 pb-4 sm:px-5">
        <InputGroup className="max-w-xs">
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput ref={searchInput} type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email" value={search} onChange={event => setSearch(event.target.value)} />
        </InputGroup>
      </div>

      {accounts.length ? <Table aria-label="Daftar pengguna" className="table-fixed border-t text-xs sm:text-sm">
        <TableHeader className="bg-muted/60"><TableRow>
          <TableHead className="pl-3.5 sm:pl-5">Pengguna</TableHead>
          <TableHead className="w-[22%] sm:w-[19%]">Peran</TableHead>
          <TableHead className="w-[72px] sm:w-28">Status</TableHead>
          {editing && <TableHead className="w-12 pr-3.5 text-right sm:w-32 sm:pr-5"><span className="sr-only">Aksi</span></TableHead>}
        </TableRow></TableHeader>
        <TableBody>{accounts.map(account => <TableRow key={account.id}>
          <TableCell className="py-2.5 pl-3.5 sm:pl-5"><AccountIdentity account={account} current={account.id === user.id} /></TableCell>
          <TableCell className="py-2.5 whitespace-normal wrap-anywhere">{roleName(data.roles, account.role)}</TableCell>
          <TableCell className="py-2.5"><Badge variant={account.active ? 'secondary' : 'outline'}>{account.active ? 'Aktif' : 'Nonaktif'}</Badge></TableCell>
          {editing && <TableCell className="p-1 text-right sm:py-2.5 sm:pr-5">
            <Tooltip><TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="size-10 px-0 text-muted-foreground sm:h-8 sm:w-auto sm:px-2" aria-label={`Ubah akses ${account.name}`}
                onClick={event => {
                  setNotice('')
                  setDialog({ account, trigger: event.currentTarget })
                }}>
                <Pencil aria-hidden="true" /><span className="hidden sm:inline">Ubah akses</span>
              </Button>
            </TooltipTrigger><TooltipContent>Ubah email dan akses</TooltipContent></Tooltip>
          </TableCell>}
        </TableRow>)}</TableBody>
      </Table> : <Empty className="rounded-none border-t py-8 md:py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Users aria-hidden="true" /></EmptyMedia>
          <EmptyTitle>Pengguna tidak ditemukan</EmptyTitle>
          <EmptyDescription>Coba nama atau alamat email lain.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button type="button" variant="outline" size="sm" onClick={() => setSearch('')}>Hapus pencarian</Button></EmptyContent>
      </Empty>}
    </Card>

    <RoleManagement roles={data.roles} accounts={data.accounts} permissions={data.permissions} editing={editing} />
    <PermissionsMatrix permissions={data.permissions} editing={editing} />
    {editing && dialog && <AccountDialog account={dialog.account} current={dialog.account?.id === user.id} roles={data.roles} restoreFocus={() => {
      const target = dialog.trigger.isConnected ? dialog.trigger : searchInput.current
      target?.focus({ preventScroll: true })
    }} onClose={() => setDialog(null)} onSaved={message => {
      if (!dialog.account) setSearch('')
      setNotice(message)
      setDialog(null)
    }} />}
  </div>
}
