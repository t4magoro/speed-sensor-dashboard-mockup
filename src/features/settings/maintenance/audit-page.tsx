import { History } from 'lucide-react'
import { NativeSelectOption } from '@/components/ui/native-select'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { date, num, time } from '@/domain/model'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { SettingsField, SettingsSelect, helpText } from '../settings-controls'

export function AuditPage({ data, search, setSearch }: WorkspacePageProps) {
  function targetKey(label: string) {
    return data.points.find(point => label === point.id || label.startsWith(`${point.id} `))?.id ?? label
  }

  const target = targetKey(search.target ?? '')
  const [selection, setSelection] = useState(target)
  const options = new Map<string, string>(data.points.map(point => [point.id, `${point.id} · ${point.name}`]))
  data.audit.forEach(entry => {
    const key = targetKey(entry.target)
    if (!options.has(key)) options.set(key, entry.target)
  })
  if (target && !options.has(target)) options.set(target, target)
  const rows = data.audit.filter(entry => !target || targetKey(entry.target) === target)

  function clearFilter() {
    setSelection('')
    if (target) setSearch({ ...search, target: undefined })
  }

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="min-w-0 gap-0 overflow-hidden rounded-lg py-0 shadow-none">
        <form className="flex min-w-0 flex-wrap items-end gap-2 p-3.5 sm:p-4" onSubmit={event => {
          event.preventDefault()
          setSearch({ ...search, target: selection || undefined })
        }}>
          <div className="min-w-0 flex-[1_1_165px] sm:max-w-80">
            <SettingsField id="audit-target" label="Objek yang diubah">
              <SettingsSelect id="audit-target" value={selection} onChange={event => setSelection(event.target.value)}>
                <NativeSelectOption value="">Semua objek</NativeSelectOption>
                {Array.from(options, ([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
              </SettingsSelect>
            </SettingsField>
          </div>
          <Button className="h-10 sm:h-9" type="submit" variant="outline">Terapkan</Button>
          {(target || selection) && <Button className="h-10 sm:h-9" type="button" variant="ghost" onClick={clearFilter}>Hapus filter</Button>}
          <p className={`${helpText} basis-full sm:ml-auto sm:basis-auto sm:self-end sm:pb-2`} role="status">{num(rows.length)} perubahan</p>
        </form>

        {rows.length ? (
          <Table aria-label="Riwayat perubahan administratif" role="table" className="block border-t border-border text-sm lg:table lg:table-fixed">
            <TableHeader className="hidden bg-muted/65 lg:table-header-group">
              <TableRow>
                <TableHead scope="col" className="w-32 pl-4">Waktu (WIB)</TableHead>
                <TableHead scope="col" className="w-[15%]">Pengguna</TableHead>
                <TableHead scope="col" className="w-[17%]">Tindakan</TableHead>
                <TableHead scope="col" className="w-[17%]">Objek</TableHead>
                <TableHead scope="col" className="pr-4">Rincian</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody role="rowgroup" className="block lg:table-row-group">
              {rows.map((entry, index) => (
                <TableRow role="row" className="grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-2 p-3.5 lg:table-row lg:p-0" key={`${entry.time}-${index}`}>
                  <TableCell role="cell" className="order-2 whitespace-normal p-0 text-xs text-muted-foreground lg:p-3 lg:pl-4">
                    <time dateTime={entry.time} className="tabular-nums">{date(entry.time)} <span className="whitespace-nowrap">{time(entry.time)} <span className="lg:hidden">WIB</span></span></time>
                  </TableCell>
                  <TableCell role="cell" className="order-3 whitespace-normal p-0 wrap-anywhere lg:p-3">
                    <span className="block text-xs text-muted-foreground lg:hidden">Pengguna</span>
                    {entry.actor}
                  </TableCell>
                  <TableCell role="cell" className="order-1 min-w-0 self-start whitespace-normal p-0 font-semibold wrap-anywhere lg:p-3">{entry.action}</TableCell>
                  <TableCell role="cell" className="order-4 whitespace-normal p-0 wrap-anywhere lg:p-3">
                    <span className="block text-xs text-muted-foreground lg:hidden">Objek</span>
                    {entry.target}
                  </TableCell>
                  <TableCell role="cell" className="order-5 col-span-2 whitespace-pre-line p-0 leading-relaxed wrap-anywhere text-muted-foreground lg:p-3 lg:pr-4">{entry.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty className="rounded-none border-t border-solid border-border py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon"><History aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>{target ? 'Belum ada perubahan untuk filter ini' : 'Belum ada perubahan'}</EmptyTitle>
              <EmptyDescription>{target ? 'Pilih objek lain untuk melihat riwayat.' : 'Perubahan konfigurasi, retensi, dan akses akun akan muncul di sini.'}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </Card>
    </div>
  )
}
