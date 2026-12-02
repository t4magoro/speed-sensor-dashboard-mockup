import { useMemo } from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react"
import { columnFilteringFeature, createColumnHelper, createFilteredRowModel, createPaginatedRowModel, createSortedRowModel, globalFilteringFeature, rowPaginationFeature, rowSortingFeature, sortFn_basic, tableFeatures, useTable, type SortingState } from "@tanstack/react-table"
import { ExportActions } from "@/shared/export/export-actions"
import { Button } from "@/components/ui/button"
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { date, day, num, status, time, type Detection, type Point } from "@/domain/model"
import { WorkspacePanel } from "@/shared/workspace/workspace-panel"
import type { ExportDocument } from "@/shared/export/document"
import { PageLink } from "@/app/workspace/link"
import type { WorkspacePageProps } from "@/app/workspace/types"
import type { WorkspaceSearch } from "@/app/workspace/search"
import { matchesRecord } from "./monitoring-data"
import { DetectionStatus, EmptyRows, km, textLink } from "./monitoring-components"

const pageSize = 12
const rightAlignedColumns = new Set(["lane", "distance", "speed", "limit", "detail"])
const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
})

const column = createColumnHelper<typeof features, Detection>()
const order = {
  new: [{ id: "time", desc: true }], old: [{ id: "time", desc: false }],
  "speed-high": [{ id: "speed", desc: true }], "speed-low": [{ id: "speed", desc: false }],
} satisfies Record<string, SortingState>

export const vehicleLogOrderLabels = { new: "Waktu terbaru", old: "Waktu terlama", "speed-high": "Kecepatan tertinggi", "speed-low": "Kecepatan terendah" } as const

function vehicleColumns(points: Point[], search: WorkspaceSearch, sortable: boolean) {
  return column.columns([
    column.accessor("time", { header: "Waktu (WIB)", enableSorting: sortable, sortFn: sortFn_basic, cell: ({ getValue }) => <time dateTime={getValue()} className="block tabular-nums"><span className="font-semibold">{time(getValue())}</span><span className="block text-xs text-muted-foreground">{date(getValue())}</span></time> }),
    column.display({ id: "point", header: "Titik", cell: ({ row }) => <div><span className="font-medium">{points.find(point => point.id === row.original.point)?.name ?? row.original.point}</span><div className="text-xs text-muted-foreground">{row.original.point}</div></div> }),
    column.display({ id: "lane", header: "Lajur", cell: ({ row }) => row.original.lane ?? "—" }),
    column.display({ id: "direction", header: "Arah", cell: ({ row }) => row.original.direction }),
    column.display({ id: "distance", header: "Jarak", cell: ({ row }) => `${num(row.original.distance)} m` }),
    column.accessor("speed", { header: "Kecepatan", enableSorting: sortable, enableGlobalFilter: false, sortFn: sortFn_basic, cell: ({ getValue }) => <strong className="font-semibold">{km(getValue())}</strong> }),
    column.display({ id: "limit", header: "Batas", cell: ({ row }) => <span className="text-muted-foreground">{km(row.original.limit)}</span> }),
    column.display({ id: "state", header: "Keadaan", cell: ({ row }) => <DetectionStatus record={row.original} /> }),
    column.display({ id: "detail", header: () => <span className="sr-only">Detail</span>, cell: ({ row }) => <PageLink module="log" id={row.original.id} search={search} title={`Detail ${row.original.id}`} className={textLink}>Detail<span className="sr-only"> {row.original.id}</span></PageLink> }),
  ])
}

function logExport(records: Detection[], points: Point[], search: WorkspaceSearch): ExportDocument {
  const point = points.find(point => point.id === search.point)
  const sort = vehicleLogOrderLabels[search.sort as keyof typeof vehicleLogOrderLabels] ?? vehicleLogOrderLabels.new
  return {
    filename: "log-kendaraan",
    title: "Log kendaraan",
    metadata: [
      ["Titik", point ? `${point.id} · ${point.name}` : "Semua titik"],
      ["Tanggal (WIB)", `${search.from ?? "Awal data"} s.d. ${search.to ?? "Akhir data"}`],
      ["Kecepatan (km/j)", `${search.min ?? "Tanpa minimum"} s.d. ${search.max ?? "Tanpa maksimum"}`],
      ["Arah", search.direction ?? "Semua arah"],
      ["Keadaan", search.state ?? "Semua keadaan"],
      ["Urutan", sort],
      ["Rekaman", num(records.length)],
    ],
    tables: [{
      title: "Rekaman kendaraan",
      headers: ["Tanggal", "Jam (WIB)", "ID titik", "Titik", "Lajur", "Arah", "Jarak (m)", "Kecepatan (km/j)", "Batas (km/j)", "Toleransi (km/j)", "Keadaan", "Melawan arah", "ID deteksi"],
      rows: records.map(record => [day(record.time), time(record.time), record.point, points.find(point => point.id === record.point)?.name ?? record.point,
        record.lane, record.direction, record.distance, record.speed, record.limit, record.tolerance, status(record).label,
        record.flags.includes("wrong") ? "Ya" : "Tidak", record.id]),
    }],
  }
}

function MobileVehicleRows({ records, points, search }: { records: Detection[]; points: Point[]; search: WorkspaceSearch }) {
  return <ul aria-label="Rekaman kendaraan" className="divide-y divide-border @min-[47rem]:hidden">
    {records.map(record => (
      <li key={record.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
        <div className="grid min-w-0 gap-0.5">
          <strong className="text-sm font-semibold">{points.find(point => point.id === record.point)?.name ?? record.point}</strong>
          <time dateTime={record.time} className="text-xs text-muted-foreground tabular-nums">{date(record.time)} · {time(record.time)} WIB</time>
        </div>
        <div className="text-right tabular-nums">
          <strong className="block text-base font-semibold leading-tight">{km(record.speed)}</strong>
          <span className="text-xs text-muted-foreground">Batas {km(record.limit)}</span>
        </div>
        <div className="grid gap-1.5">
          <p className="text-xs text-muted-foreground">{record.direction}{record.lane != null && ` · Lajur ${record.lane}`} · {num(record.distance)} m</p>
          <DetectionStatus record={record} />
        </div>
        <PageLink module="log" id={record.id} search={search} className={`inline-flex min-h-10 items-center gap-1 justify-self-end rounded-md px-1 text-xs ${textLink}`}>
          Detail<span className="sr-only"> {record.id}</span><ChevronRight className="size-3.5" aria-hidden="true" />
        </PageLink>
      </li>
    ))}
  </ul>
}

export function VehicleTable({ records, points, search, setSearch, mayExport = false }: {
  records: Detection[]; points: Point[]; search: WorkspaceSearch; setSearch?: WorkspacePageProps["setSearch"]; mayExport?: boolean
}) {
  const columns = useMemo(() => vehicleColumns(points, search, Boolean(setSearch)), [points, search, setSearch])
  const filters = { point: search.point, from: search.from, to: search.to, min: search.min, max: search.max, direction: search.direction, state: search.state }
  const count = records.reduce((total, record) => total + Number(!setSearch || matchesRecord(record, filters)), 0)
  const pageIndex = Math.min(Math.max(0, (Number.parseInt(search.page ?? "", 10) || 1) - 1), Math.max(0, Math.ceil(count / pageSize) - 1))
  const sorting = order[search.sort as keyof typeof order] ?? order.new
  const table = useTable({
    features, columns, data: records, getRowId: record => record.id,
    globalFilterFn: (row, _column, value: WorkspaceSearch) => matchesRecord(row.original, value),
    autoResetPageIndex: false,
    enableMultiSort: false,
    enableSortingRemoval: false,
    state: { globalFilter: setSearch ? filters : undefined, sorting, pagination: { pageIndex, pageSize } },
    onSortingChange: updater => {
      const next = (typeof updater === "function" ? updater(sorting) : updater)[0]
      const sort = next?.id === "speed" ? (next.desc ? "speed-high" : "speed-low") : (next?.desc === false ? "old" : "new")
      setSearch?.({ ...search, sort, page: undefined })
    },
    onPaginationChange: updater => {
      const current = { pageIndex, pageSize }
      const next = typeof updater === "function" ? updater(current) : updater
      setSearch?.({ ...search, page: String(next.pageIndex + 1) })
    },
  })

  const empty = <EmptyRows>{setSearch ? "Tidak ada rekaman pada filter ini. Ubah tanggal atau filter kendaraan." : "Belum ada rekaman di titik ini."}</EmptyRows>
  const rows = table.getRowModel().rows
  const actions = mayExport && <ExportActions rowCount={count} getDocument={() => logExport(table.getPrePaginatedRowModel().rows.map(row => row.original), points, search)} />
  const result = (
    <div className={`@container min-w-0 ${setSearch ? "border-t border-border" : rows.length ? "ops-table-frame" : ""}`}>
      {rows.length ? (<>
        <MobileVehicleRows records={rows.map(row => row.original)} points={points} search={search} />
        <div className="hidden min-w-0 @min-[47rem]:block">
          <Table aria-label="Rekaman kendaraan" className="text-[13px] [&_:is(th,td):first-child]:pl-5 [&_:is(th,td):last-child]:pr-5">
            <TableHeader className="ops-table-head">
              {table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => {
                const sorted = header.column.getIsSorted()
                const Icon = sorted === "desc" ? ArrowDown : sorted === "asc" ? ArrowUp : ArrowUpDown
                const rightAligned = rightAlignedColumns.has(header.column.id)
                return (
                  <TableHead key={header.id} scope="col" className={`text-xs ${rightAligned ? "text-right" : ""}`} aria-sort={sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined}>
                    {header.column.getCanSort() ? <Button variant="ghost" size="sm" className={`h-7 px-1.5 text-xs font-semibold ${rightAligned ? "-mr-1.5" : "-ml-1.5"}`} type="button" onClick={header.column.getToggleSortingHandler()}><table.FlexRender header={header} /> <Icon className="size-3" aria-hidden="true" /></Button> : <table.FlexRender header={header} />}
                  </TableHead>
                )
              })}</TableRow>)}
            </TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.id}>
                  {row.getAllCells().map(cell => <TableCell key={cell.id} className={rightAlignedColumns.has(cell.column.id) ? "text-right tabular-nums" : undefined}><table.FlexRender cell={cell} /></TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </>) : setSearch ? <div className="p-4 sm:p-5">{empty}</div> : empty}
      {setSearch && count > 0 && <Pagination className="flex-wrap justify-between gap-2 border-t border-border px-4 py-2.5 sm:px-5" aria-label="Halaman log kendaraan">
        <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">{num(pageIndex * pageSize + 1)}–{num(Math.min(count, (pageIndex + 1) * pageSize))} dari {num(count)} rekaman</span>
        <PaginationContent className="flex-wrap gap-2">
          <PaginationItem><Button variant="outline" size="sm" className="max-sm:min-h-10 max-sm:min-w-10" type="button" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><ChevronLeft className="size-4" aria-hidden="true" /><span className="sr-only @min-[29rem]:not-sr-only">Sebelumnya</span></Button></PaginationItem>
          <PaginationItem><Button variant="outline" size="sm" className="max-sm:min-h-10 max-sm:min-w-10" type="button" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}><span className="sr-only @min-[29rem]:not-sr-only">Selanjutnya</span><ChevronRight className="size-4" aria-hidden="true" /></Button></PaginationItem>
        </PaginationContent>
      </Pagination>}
    </div>
  )
  if (!setSearch) return <>{actions}{result}</>

  const sortLabel = vehicleLogOrderLabels[search.sort as keyof typeof vehicleLogOrderLabels] ?? vehicleLogOrderLabels.new
  const resultContext = [
    `${num(count)} rekaman`,
    sortLabel,
    search.direction,
    search.state,
    search.min != null && `Min. ${km(Number(search.min))}`,
    search.max != null && `Maks. ${km(Number(search.max))}`,
  ].filter(Boolean).join(" · ")
  return (
    <WorkspacePanel title="Rekaman kendaraan" description={resultContext} actions={actions} bodyClassName="p-0 sm:p-0">
      {result}
    </WorkspacePanel>
  )
}
