import { ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { ExportActions } from '@/shared/export/export-actions'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { canAccess, canManage } from '@/domain/access'
import { date, num, time, type CaseStatus, type WorkspaceSnapshot, type Detection, type Violation } from '@/domain/model'
import { PageLink } from '@/app/workspace/link'
import type { WorkspacePageProps } from '@/app/workspace/types'
import type { WorkspaceSearch } from '@/app/workspace/search'
import { CaseFilters, CaseRows, Empty, StatusBadge, caseKind, panel, pointName, recordIndex } from './case-components'
import { CaseDetail } from './case-detail'
import { evidenceLabels } from './case-evidence'
import { caseKinds, caseOrders, caseStatuses, listViolations } from './violation-list'

const pageSize = 12

function casePlate(entry: Violation) {
  if (entry.verifiedPlate) return { value: entry.verifiedPlate, label: 'Terverifikasi' }
  if (entry.plateUnreadable || entry.evidence === 'unreadable') return { value: '—', label: 'Plat tidak terbaca' }
  if (entry.originalPlate) return { value: entry.originalPlate, label: 'Belum diverifikasi' }
  return { value: '—', label: 'Plat belum tersedia' }
}

function Speed({ record }: { record: Detection | undefined }) {
  return <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
    <strong className={record?.flags.includes('speed') ? 'text-status-danger-foreground' : undefined}>
      {record ? `${num(record.speed)} km/j` : '—'}
    </strong>
    {record && <small className="text-xs text-muted-foreground">Batas {num(record.limit)}</small>}
  </span>
}

function StatusFilters({ counts, total, search }: { counts: Record<CaseStatus, number>; total: number; search: WorkspaceSearch }) {
  return <nav aria-label="Filter status kasus" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
    {([undefined, ...caseStatuses] as const).map((status) => {
      const active = search.status === status
      return <PageLink key={status ?? 'all'} module="pelanggaran" search={{ ...search, status, page: undefined }} aria-current={active ? 'page' : undefined}
        className={`flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-lg border px-2 text-xs font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-1.5 sm:px-3 sm:text-sm ${active ? 'border-primary bg-accent text-accent-foreground' : 'bg-card text-foreground'}`}>
        <span>{status ?? <>Semua<span className="sr-only sm:not-sr-only"> kasus</span></>}</span>
        <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
          {num(status ? counts[status] : total)}
        </span>
      </PageLink>
    })}
  </nav>
}

function CaseList({ pageEntries, data, records, search }: {
  pageEntries: Violation[]; data: WorkspaceSnapshot; records: ReadonlyMap<string, Detection>; search: WorkspaceSearch
}) {
  const cellHelp = 'block text-xs whitespace-normal text-muted-foreground'
  return <>
    <div className="hidden lg:block">
      <Table aria-label="Daftar pelanggaran">
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className="pl-4">Kasus</TableHead>
            <TableHead scope="col">Titik pantau</TableHead>
            <TableHead scope="col">Waktu (WIB)</TableHead>
            <TableHead scope="col">Jenis</TableHead>
            <TableHead scope="col">Kecepatan</TableHead>
            <TableHead scope="col">Status</TableHead>
            <TableHead scope="col" className="w-9"><span className="sr-only">Buka detail</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageEntries.map((entry) => {
            const record = records.get(entry.recordId)
            const plate = casePlate(entry)
            return <TableRow key={entry.id} className="relative focus-within:bg-muted/60">
              <TableCell className="py-3 pl-4">
                <PageLink module="pelanggaran" id={entry.id} search={search} aria-label={`Buka kasus ${entry.id}`}
                  className="rounded-sm font-semibold text-primary outline-ring after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
                  {entry.id}
                </PageLink>
                <span className={cellHelp} title={plate.label}>{plate.value === '—' ? plate.label : plate.value}</span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <strong className="font-medium">{pointName(data, entry.point)}</strong>
                <span className={cellHelp}>{entry.point}</span>
              </TableCell>
              <TableCell className="tabular-nums"><time dateTime={entry.time}><strong className="font-medium">{time(entry.time)}</strong><span className={cellHelp}>{date(entry.time)}</span></time></TableCell>
              <TableCell className="whitespace-normal">{caseKind(record)}</TableCell>
              <TableCell><Speed record={record} /></TableCell>
              <TableCell><StatusBadge status={entry.status} /></TableCell>
              <TableCell className="pr-4"><ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" /></TableCell>
            </TableRow>
          })}
        </TableBody>
      </Table>
    </div>
    <ul aria-label="Daftar pelanggaran" className="divide-y lg:hidden">
      {pageEntries.map((entry) => {
        const record = records.get(entry.recordId)
        const plate = casePlate(entry)
        return <li key={entry.id}>
          <PageLink module="pelanggaran" id={entry.id} search={search} className="grid gap-1.5 px-3 py-3.5 outline-offset-[-2px] hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:px-4">
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold text-primary"><span className="sr-only">Buka kasus </span>{entry.id}</span>
              <span className="flex items-center gap-2"><StatusBadge status={entry.status} /><ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" /></span>
            </span>
            <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <span className="font-medium">{pointName(data, entry.point)}</span>
              <time dateTime={entry.time} className="text-right text-xs text-muted-foreground tabular-nums">{date(entry.time)}<span className="block">{time(entry.time)} WIB</span></time>
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs">
              <span className="text-muted-foreground">{caseKind(record)}{plate.value !== '—' ? ` · ${plate.value}` : ''}</span>
              <Speed record={record} />
            </span>
          </PageLink>
        </li>
      })}
    </ul>
  </>
}

export function ViolationsPage({ data, user, id, search, setSearch }: WorkspacePageProps) {
  const queueViewport = useRef<HTMLDivElement>(null)
  const records = recordIndex(data)
  const { entries, counts, total } = listViolations(data.cases, records, search)
  const mayEdit = canManage(user.role, 'pelanggaran', data.permissions)
  const mayOpenLog = canAccess(user.role, 'log', data.permissions)
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize))
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(search.page) || 1)))
  const start = (page - 1) * pageSize
  const pageEntries = entries.slice(start, start + pageSize)
  const advancedFilterCount = [search.target, search.point, search.from || search.to, search.kind].filter(Boolean).length
  const activeFilters = advancedFilterCount > 0 || !!search.status
  const sort = (search.sort ?? 'new') as keyof typeof caseOrders
  const selected = id && data.cases.find((entry) => entry.id === id)

  useLayoutEffect(() => {
    const viewport = queueViewport.current
    const row = viewport?.querySelector('[aria-current="page"]')
    if (!viewport?.clientHeight || !row) return

    const bounds = viewport.getBoundingClientRect()
    const active = row.getBoundingClientRect()
    if (active.top < bounds.top) viewport.scrollTop += active.top - bounds.top
    else if (active.bottom > bounds.bottom) viewport.scrollTop += active.bottom - bounds.bottom
  }, [id])

  if (selected) {
    const selectedIndex = entries.findIndex((entry) => entry.id === selected.id)
    const queueStart = selectedIndex >= 0 ? Math.floor(selectedIndex / pageSize) * pageSize : start
    const queue = entries.slice(queueStart, queueStart + pageSize)
    return <div className={`grid min-w-0 items-start gap-4 ${queue.length > 1 ? 'xl:grid-cols-[minmax(17rem,21%)_minmax(0,1fr)]' : ''}`}>
      {queue.length > 1 && <Card className={`${panel} sticky top-5 hidden overflow-hidden xl:flex`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b px-4 py-3">
          <h2 id="case-queue" className="text-sm font-semibold">Antrean kasus</h2>
          <span className="text-xs text-muted-foreground tabular-nums">{num(queueStart + 1)}–{num(queueStart + queue.length)} dari {num(entries.length)}</span>
        </div>
        <ScrollArea viewportProps={{ ref: queueViewport, role: 'region', 'aria-labelledby': 'case-queue', tabIndex: 0, className: 'max-h-[calc(100dvh-10rem)] overscroll-contain' }}>
          <CaseRows data={data} records={records} entries={queue} selected={selected.id} search={search} mayOpenCase />
        </ScrollArea>
      </Card>}
      <CaseDetail key={selected.id} entry={selected} data={data} record={records.get(selected.recordId)} mayEdit={mayEdit} mayOpenLog={mayOpenLog} />
    </div>
  }

  return <div className="grid min-w-0 gap-4">
    <StatusFilters counts={counts} total={total} search={search} />
    <Collapsible className="grid min-w-0 gap-2">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="outline" className="group min-h-11 justify-between sm:hidden">
          <span className="flex items-center gap-2"><SlidersHorizontal aria-hidden="true" /> Filter kasus{advancedFilterCount > 0 && ` (${num(advancedFilterCount)})`}</span>
          <ChevronDown aria-hidden="true" className="text-muted-foreground group-data-[state=open]:rotate-180" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent forceMount className="hidden data-[state=open]:block sm:block">
        <CaseFilters key={JSON.stringify([search.point, search.from, search.to, search.kind, search.target])} data={data} search={search} setSearch={setSearch} />
      </CollapsibleContent>
    </Collapsible>
    <Card aria-labelledby="case-list-heading" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 sm:px-4">
        <div>
          <h2 id="case-list-heading" className="text-base font-semibold">Daftar kasus</h2>
          <p className="text-xs text-muted-foreground tabular-nums" role="status">{num(entries.length)} hasil{search.status ? ` · ${search.status}` : ''}</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <FieldLabel htmlFor="case-sort" className="text-xs">Urutkan</FieldLabel>
            <NativeSelect id="case-sort" size="sm" value={sort} onChange={(event) => setSearch({ ...search, sort: event.target.value, page: undefined })}>
              {Object.entries(caseOrders).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          {mayEdit && <ExportActions rowCount={entries.length} getDocument={() => ({
            filename: 'pelanggaran-kecepatan',
            title: 'Pelanggaran kecepatan',
            metadata: [
              ['Titik pantau', search.point ? `${search.point} · ${pointName(data, search.point)}` : 'Semua titik'],
              ['Periode (WIB)', `${search.from ?? 'Awal data'} s.d. ${search.to ?? 'Akhir data'}`],
              ['Jenis', search.kind ? caseKinds[search.kind as keyof typeof caseKinds] : 'Semua jenis'],
              ['Status', search.status ?? 'Semua status'],
              ['ID kasus atau plat', search.target ?? 'Semua'], ['Urutan', caseOrders[sort]],
            ],
            tables: [{
              title: 'Daftar kasus',
              headers: ['ID kasus', 'Titik pantau', 'Waktu (WIB)', 'Jenis', 'Kecepatan (km/j)', 'Batas (km/j)', 'Status', 'Sumber', 'Bacaan awal', 'Plat terverifikasi', 'Bukti foto'],
              rows: entries.map((entry) => {
                const record = records.get(entry.recordId)
                return [entry.id, `${entry.point} · ${pointName(data, entry.point)}`, `${date(entry.time)}, ${time(entry.time)}`, caseKind(record),
                  record?.speed ?? '—', record?.limit ?? '—', entry.status, entry.source, entry.originalPlate || '—', entry.verifiedPlate || '—', evidenceLabels[entry.evidence]]
              }),
            }],
          })} />}
        </div>
      </div>
      {pageEntries.length > 0 ? <CaseList pageEntries={pageEntries} data={data} records={records} search={search} /> : <div className="p-3 sm:p-4">
        <Empty title="Tidak ada kasus">{activeFilters ? 'Ubah pencarian atau filter untuk mencari kasus lain.' : 'Belum ada pelanggaran dalam data yang tersedia.'}</Empty>
      </div>}
      {pageCount > 1 && <Pagination aria-label="Halaman daftar kasus" className="flex-wrap justify-between gap-2 border-t px-3 py-2 sm:px-4">
        <span className="text-xs text-muted-foreground tabular-nums">{num(start + 1)}–{num(start + pageEntries.length)} dari {num(entries.length)} kasus</span>
        <PaginationContent>
          <PaginationItem><Button variant="outline" size="sm" type="button" disabled={page === 1}
            onClick={() => setSearch({ ...search, page: page > 2 ? String(page - 1) : undefined })}>
            <ChevronLeft aria-hidden="true" /> Sebelumnya
          </Button></PaginationItem>
          <PaginationItem><Button variant="outline" size="sm" type="button" disabled={page === pageCount}
            onClick={() => setSearch({ ...search, page: String(page + 1) })}>
            Selanjutnya <ChevronRight aria-hidden="true" />
          </Button></PaginationItem>
        </PaginationContent>
      </Pagination>}
    </Card>
  </div>
}
