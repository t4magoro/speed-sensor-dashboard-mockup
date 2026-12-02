import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { canAccess } from "@/domain/access"
import { date, day, metrics, num, time, type WorkspaceSnapshot, type Detection, type Point } from "@/domain/model"
import { PageLink } from "@/app/workspace/link"
import type { WorkspacePageProps } from "@/app/workspace/types"
import { WorkspacePanel } from "@/shared/workspace/workspace-panel"
import { filterRecords, hourOf, hourRange, hourlyActivity, selectHours } from "./monitoring-data"
import { EmptyRows, FilterForm, km, MetricCards, NetworkBadge, pct, PointField, RadarBadge, SelectField, textLink, touchLink } from "./monitoring-components"

function HourlyChart({ records, search, setSearch, mayOpenStatistics }: Pick<WorkspacePageProps, "search" | "setSearch"> & {
  records: Detection[]; mayOpenStatistics: boolean
}) {
  const { visible, peak, selected } = selectHours(hourlyActivity(records), search.jam)
  const plot = useRef<HTMLDivElement>(null)
  const [plotOverflows, setPlotOverflows] = useState(false)
  const rangeStart = records.at(-1)?.time
  const rangeEnd = records[0]?.time
  const dayFrom = day(rangeStart)
  const dayTo = day(rangeEnd)
  const dateRange = !dayFrom ? "WIB" : dayFrom === dayTo ? `${date(rangeEnd)} · WIB` : `${date(rangeStart)} – ${date(rangeEnd)} · WIB`

  const peakCount = peak?.total ?? 0
  const axisStep = peakCount < 25 ? 1 : peakCount < 100 ? 5 : 25
  const max = Math.max(4, Math.ceil(peakCount / (axisStep * 4)) * axisStep * 4)
  const sample = selected ? metrics(records.filter(record => hourOf(record.time) === selected.label)) : null

  useLayoutEffect(() => {
    const viewport = plot.current
    if (!viewport) return
    const update = () => setPlotOverflows(viewport.scrollWidth > viewport.clientWidth + 1)
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    update()
    return () => observer.disconnect()
  }, [visible.length])

  useLayoutEffect(() => {
    const scroller = plot.current
    const button = scroller?.querySelector('button[aria-pressed="true"]')
    if (!scroller || !button) return
    const bounds = scroller.getBoundingClientRect()
    const activeBounds = button.getBoundingClientRect()
    if (activeBounds.left < bounds.left) scroller.scrollLeft += activeBounds.left - bounds.left
    if (activeBounds.right > bounds.right) scroller.scrollLeft += activeBounds.right - bounds.right
  }, [selected?.label])

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    const keyboardStops: Record<string, number> = {
      ArrowLeft: Math.max(0, position - 1), ArrowRight: Math.min(visible.length - 1, position + 1), Home: 0, End: visible.length - 1,
    }
    const next = keyboardStops[event.key]
    if (next == null) return
    event.preventDefault()
    const buttons = event.currentTarget.closest("ul")?.querySelectorAll("button")
    buttons?.[next]?.focus()
  }

  return (
    <WorkspacePanel title="Volume kendaraan per jam" description={dateRange}
      actions={mayOpenStatistics && <PageLink module="statistik" search={{ point: search.point, ...(search.period === "all" ? {} : { from: dayFrom || undefined, to: dayTo || undefined }) }} className={touchLink}>Buka statistik</PageLink>}>
        {selected && sample ? (
          <div className="ops-hour-layout">
            <div className="min-w-0 pt-0.5">
              <div className="ops-hour-plot">
                <div className="ops-hour-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map(mark => <span key={mark}>{num(max * mark)}</span>)}</div>
                <ScrollArea orientation="horizontal" className="pb-2.5" viewportProps={{ ref: plot, className: 'ops-hour-scroll', role: 'region', 'aria-label': 'Grafik volume kendaraan per jam', 'aria-describedby': plotOverflows ? 'hour-scroll-hint' : undefined }}>
                  <ul className="ops-hour-bars" style={{ "--hour-count": visible.length } as CSSProperties}>
                    {visible.map((hour, index) => (
                      <li key={hour.label} className="min-w-0">
                        <Button
                          type="button"
                          variant="ghost"
                          className="ops-hour h-auto items-stretch justify-stretch gap-0 rounded-none p-0 font-normal transition-none hover:bg-transparent dark:hover:bg-transparent"
                          aria-label={`${hourRange(hour.label)} WIB, ${num(hour.total)} kendaraan`}
                          aria-pressed={hour === selected}
                          onClick={() => setSearch({ ...search, jam: hour.label })}
                          onKeyDown={event => moveFocus(event, index)}
                        >
                          <span className="ops-hour-bar-cell" aria-hidden="true"><span className="ops-hour-bar" style={{ height: `${100 * hour.total / max}%` }}>{hour.total > 0 && <span>{num(hour.total)}</span>}</span></span>
                          <span className="ops-hour-label" aria-hidden="true">{hour.label}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              </div>
              {plotOverflows && <p id="hour-scroll-hint" className="text-right text-xs text-muted-foreground">Geser grafik untuk melihat jam lain.</p>}
            </div>
            <aside className="ops-hour-summary" aria-label="Ringkasan jam terpilih" aria-live="polite">
              <Badge variant="secondary" className="ops-hour-badge text-[11px] font-medium">{selected === peak ? "Jam tersibuk" : "Jam terpilih"}</Badge>
              <h3 className="ops-selected-range text-[19px] font-semibold tracking-tight tabular-nums">{hourRange(selected.label)} <small className="ml-1 text-[11px] tracking-normal text-muted-foreground">WIB</small></h3>
              <p className="ops-hour-reading text-[12px] text-muted-foreground"><strong className="mr-1 text-[36px] leading-none font-semibold tracking-tight text-metric tabular-nums">{num(sample.count)}</strong> kendaraan</p>
              <dl className="ops-hour-numbers text-[12px]">
                <div><dt>Rata-rata</dt><dd>{km(sample.avg)}</dd></div>
                <div><dt>Di atas batas</dt><dd>{pct(sample.over)}</dd></div>
              </dl>
            </aside>
          </div>
        ) : <EmptyRows>Belum ada kendaraan pada periode ini.</EmptyRows>}
    </WorkspacePanel>
  )
}

function OverviewPoints({ points, records, mayOpenPoints }: { points: Point[]; records: Detection[]; mayOpenPoints: boolean }) {
  return (
    <WorkspacePanel title="Status titik" actions={mayOpenPoints && <PageLink module="titik" className={touchLink}>Semua titik</PageLink>}>
        {points.length ? (
          <div className="ops-table-frame">
            <Table aria-label="Status titik pantau" className="ops-overview-table text-[12px]">
              <TableHeader className="ops-table-head">
                <TableRow><TableHead className="px-2.5">Titik</TableHead><TableHead>Bacaan terakhir</TableHead><TableHead>Keadaan</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {points.map(point => {
                  const latest = records.find(record => record.point === point.id)
                  return (
                    <TableRow key={point.id}>
                      <th scope="row" className="px-2.5 py-1.5 text-left">
                        <span className="mr-1.5 text-[11px] font-medium text-muted-foreground">{point.id}</span>
                        {mayOpenPoints ? <PageLink module="titik" id={point.id} className={textLink}>{point.name}</PageLink> : <span className="font-semibold">{point.name}</span>}
                      </th>
                      <TableCell className="p-1.5 pl-2 tabular-nums" title={latest ? `${date(latest.time)} · ${time(latest.time)} WIB` : undefined}>
                        {km(latest?.speed)}{latest && <span className="sr-only"> pada {date(latest.time)}, {time(latest.time)} WIB</span>}
                      </TableCell>
                      <TableCell className="p-1.5 pl-2"><div className="flex flex-wrap items-center gap-1"><NetworkBadge point={point} />{point.radar === "Normal" ? <span className="sr-only">Radar normal</span> : <RadarBadge point={point} />}</div></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        ) : <EmptyRows>Tidak ada titik pada filter ini.</EmptyRows>}
    </WorkspacePanel>
  )
}

function OverviewIncidents({ incidents, records, points, mayReview }: { incidents: WorkspaceSnapshot["cases"]; records: Detection[]; points: Point[]; mayReview: boolean }) {
  const flags = { speed: "Melebihi batas", wrong: "Melawan arah" }
  return (
    <WorkspacePanel title={mayReview ? "Pelanggaran terbaru" : "Jumlah pelanggaran"}
      actions={mayReview && <PageLink module="pelanggaran" className={touchLink}>Daftar kasus</PageLink>}>
        {!mayReview ? (
          <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
            {(Object.entries(flags) as Array<[keyof typeof flags, string]>).map(([flag, label]) => <div key={flag}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{num(records.filter(record => record.flags.includes(flag)).length)}</dd></div>)}
          </dl>
        ) : incidents.length ? (
          <ul className="divide-y border-t">
            {incidents.slice(0, 3).map(incident => {
              const record = records.find(item => item.id === incident.recordId)
              return (
                <li key={incident.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-xs">
                  <div><PageLink module="pelanggaran" id={incident.id} className={`text-sm ${textLink}`}>{points.find(point => point.id === incident.point)?.name ?? incident.point}</PageLink><p className="mt-0.5 text-muted-foreground tabular-nums">{incident.id} · <time dateTime={incident.time}>{date(incident.time)} · {time(incident.time)} WIB</time></p></div>
                  <span className="text-muted-foreground">{record?.flags.map(flag => flags[flag]).join(" · ") || "Pelanggaran"}</span>
                </li>
              )
            })}
          </ul>
        ) : <EmptyRows>Tidak ada kasus pada periode ini.</EmptyRows>}
    </WorkspacePanel>
  )
}

export function OverviewPage({ data, user, search, setSearch }: WorkspacePageProps) {
  const latestDay = day(data.records[0]?.time)
  const records = filterRecords(data.records, { point: search.point, ...(search.period === "all" ? {} : { from: latestDay, to: latestDay }) })
  const points = data.points.filter(point => !search.point || search.point === point.id)
  const mayReview = canAccess(user.role, "pelanggaran", data.permissions)
  const mayOpenStatistics = canAccess(user.role, "statistik", data.permissions)
  const mayOpenPoints = canAccess(user.role, "titik", data.permissions)
  const included = mayReview ? new Set(records.map(record => record.id)) : null
  const incidents = included ? data.cases.filter(incident => included.has(incident.recordId)) : []

  return (
    <div className="ops-page">
      <FilterForm fields={["point", "period"]} search={search} setSearch={setSearch}>
        <PointField points={data.points} value={search.point} />
        <SelectField label="Periode" name="period" value={search.period ?? "today"} className="w-[191px] max-w-full" options={[["today", "Hari terbaru"], ["all", "Semua tanggal"]]} />
      </FilterForm>
      <MetricCards records={records} />
      <HourlyChart records={records} search={search} setSearch={setSearch} mayOpenStatistics={mayOpenStatistics} />
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <OverviewPoints points={points} records={data.records} mayOpenPoints={mayOpenPoints} />
        <OverviewIncidents incidents={incidents} records={records} points={points} mayReview={mayReview} />
      </div>
    </div>
  )
}
