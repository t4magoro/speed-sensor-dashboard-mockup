import { Bar, BarChart, CartesianGrid, Cell, Dot, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts"
import { ExportActions } from "@/shared/export/export-actions"
import { WorkspacePanel } from "@/shared/workspace/workspace-panel"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { canAccess, canManage } from "@/domain/access"
import { date, day, metrics, num, type Detection, type Point } from "@/domain/model"
import type { ExportDocument } from "@/shared/export/document"
import { PageLink } from "@/app/workspace/link"
import type { WorkspacePageProps } from "@/app/workspace/types"
import type { WorkspaceSearch } from "@/app/workspace/search"
import { filterRecords, hourlyActivity, hourRange, speedStates } from "./monitoring-data"
import { DateField, EmptyRows, FilterForm, km, MetricCards, pct, PointField, textLink } from "./monitoring-components"

const volume = {
  safe: { label: speedStates.safe, color: "var(--chart-1)" },
  near: { label: speedStates.near, color: "var(--chart-3)" },
  over: { label: speedStates.over, color: "var(--chart-4)" },
  extreme: { label: speedStates.extreme, color: "var(--chart-5)" },
} satisfies ChartConfig

const distribution = { total: { label: "Kendaraan", color: "var(--chart-1)" } } satisfies ChartConfig
const trend = { above: { label: "Di atas batas", color: "var(--chart-1)" } } satisfies ChartConfig
const axisLabel = { axisLine: false, tickLine: false, tickMargin: 8, tick: { fill: 'var(--muted-foreground)' } }
const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })
const dayLength = 86_400_000

function histogram(records: Detection[], p85: number | null) {
  const scales = [0, 10, 20, 30, 40, 50].map(bound => ({
    label: bound === 50 ? "≥50" : `${bound}–${bound + 9}`,
    total: 0,
    p85: p85 != null && p85 >= bound && (bound === 50 || p85 < bound + 10),
  }))
  for (const row of records) scales[Math.min(5, Math.floor(row.speed / 10))].total += 1
  return scales
}

function dailyTrend(records: Detection[]) {
  const groups = new Map<number, Detection[]>()
  for (const record of records) {
    const stamp = Date.parse(`${day(record.time)}T00:00:00+07:00`)
    const group = groups.get(stamp) ?? []
    group.push(record)
    groups.set(stamp, group)
  }
  const dates = [...groups.keys()].sort((left, right) => left - right)
  const start = dates[0]
  const end = dates.at(-1) ?? start
  return Array.from({ length: (end - start) / dayLength + 1 }, (_, index) => {
    const stamp = start + index * dayLength
    const { count, over } = metrics(groups.get(stamp) ?? [])
    return { stamp, count, above: over }
  })
}

type PointMetric = { point: Point; summary: ReturnType<typeof metrics> }

function statisticsExport(records: Detection[], points: PointMetric[], search: WorkspaceSearch): ExportDocument {
  const overview = metrics(records)
  const point = points.find(({ point }) => point.id === search.point)?.point
  const columns = ["Kendaraan", "Rata-rata (km/j)", "P85 (km/j)", "Di atas batas (%)"]

  return {
    filename: "statistik-kecepatan",
    title: "Statistik kecepatan",
    metadata: [
      ["Titik", point ? `${point.id} · ${point.name}` : "Semua titik"],
      ["Tanggal (WIB)", `${search.from ?? "Awal data"} s.d. ${search.to ?? "Akhir data"}`],
    ],
    tables: [
      { title: "Ringkasan", headers: columns, rows: [[overview.count, overview.avg, overview.p85, overview.over]] },
      {
        title: "Ringkasan per titik",
        headers: ["ID titik", "Titik", ...columns],
        rows: points.map(({ point, summary }) => [point.id, point.name, summary.count, summary.avg, summary.p85, summary.over]),
      },
      {
        title: "Volume per jam",
        headers: ["Jam (WIB)", ...Object.values(speedStates), "Kendaraan"],
        rows: hourlyActivity(records).map(hour => [hourRange(hour.label), hour.safe, hour.near, hour.over, hour.extreme, hour.total]),
      },
      {
        title: "Sebaran kecepatan",
        headers: ["Rentang (km/j)", "Kendaraan", "Rentang P85"],
        rows: histogram(records, overview.p85).map(group => [group.label === "≥50" ? "50 atau lebih" : group.label, group.total, group.p85 ? "Ya" : "Tidak"]),
      },
      {
        title: "Tren harian",
        headers: ["Tanggal (WIB)", "Kendaraan", "Di atas batas (%)"],
        rows: dailyTrend(records).map(({ stamp, count, above }) => [day(new Date(stamp)), count, above]),
      },
    ],
  }
}

function HourlyVolume({ records }: { records: Detection[] }) {
  const hours = hourlyActivity(records)
  const peak = hours.reduce((highest, hour) => hour.total > highest.total ? hour : highest)
  return (
    <WorkspacePanel
      title="Volume kendaraan per jam"
      description={`Puncak ${hourRange(peak.label)} WIB · ${num(peak.total)} kendaraan`}
      bodyClassName="px-2.5 sm:px-5"
    >
      <ChartContainer config={volume} className="aspect-auto h-[216px] w-full min-w-0 sm:h-[238px]" aria-label="Volume kendaraan per jam menurut keadaan kecepatan">
        <BarChart data={hours} margin={{ left: 0, right: 6, top: 8 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" minTickGap={7} {...axisLabel} />
          <YAxis width={38} allowDecimals={false} tickFormatter={num} {...axisLabel} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={label => `${hourRange(String(label))} WIB`} />} />
          <ChartLegend verticalAlign="bottom" itemSorter={null} content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1.5 pt-2" />} />
          {Object.keys(volume).map(key => <Bar key={key} dataKey={key} stackId="volume" fill={`var(--color-${key})`} maxBarSize={35} isAnimationActive={false} />)}
        </BarChart>
      </ChartContainer>
    </WorkspacePanel>
  )
}

function SpeedDistribution({ records }: { records: Detection[] }) {
  const p85 = metrics(records).p85
  const groups = histogram(records, p85)
  const marker = groups.find(group => group.p85)
  return (
    <WorkspacePanel title="Sebaran kecepatan" description={`Rentang (km/j) · P85 ${km(p85)}`} bodyClassName="px-2.5 sm:px-5">
      <ChartContainer config={distribution} className="aspect-auto h-[196px] w-full min-w-0" aria-label={`Sebaran kecepatan. P85 ${km(p85)}`}>
        <BarChart data={groups} margin={{ top: 20, right: 6, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" {...axisLabel} interval={0} />
          <YAxis width={40} allowDecimals={false} tickFormatter={num} {...axisLabel} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={label => `${label} km/j`} />} />
          <Bar dataKey="total" fill="var(--color-total)" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            {groups.map(group => <Cell key={group.label} fill={group.p85 ? "var(--chart-2)" : "var(--color-total)"} />)}
          </Bar>
          {marker && <ReferenceLine x={marker.label} stroke="var(--foreground)" strokeDasharray="3 3" label={{ value: "P85", position: "top", fill: "var(--foreground)", fontSize: 11 }} />}
        </BarChart>
      </ChartContainer>
    </WorkspacePanel>
  )
}

function DailyTrend({ records }: { records: Detection[] }) {
  const points = dailyTrend(records)
  const daysWithData = points.filter(point => point.above != null).length
  return (
    <WorkspacePanel
      title="Persentase di atas batas per hari"
      description={`${num(daysWithData)} hari dengan deteksi`}
      bodyClassName="px-2.5 sm:px-5"
    >
      <ChartContainer config={trend} className="aspect-auto h-[196px] w-full min-w-0" aria-label="Tren harian persentase kendaraan di atas batas">
        <LineChart data={points} margin={{ top: 20, right: 10, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="stamp" tickFormatter={value => shortDate.format(value)} minTickGap={12} {...axisLabel} />
          <YAxis domain={[0, 100]} width={40} ticks={[0, 25, 50, 75, 100]} tickFormatter={pct} {...axisLabel} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={label => shortDate.format(Number(label))} formatter={value => <span className="font-medium tabular-nums">{pct(Number(value))}</span>} />} />
          <Line dataKey="above" type="linear" stroke="var(--color-above)" strokeWidth={2} isAnimationActive={false} dot={({ cx, cy, index }) => {
            if (points[index]?.above == null) return null
            const isolated = points[index - 1]?.above == null && points[index + 1]?.above == null
            return isolated || daysWithData <= 10 ? <Dot cx={cx} cy={cy} r={3} fill="var(--color-above)" /> : null
          }} />
        </LineChart>
      </ChartContainer>
    </WorkspacePanel>
  )
}

function PointSummary({ points, mayOpenPoint }: { points: PointMetric[]; mayOpenPoint: boolean }) {
  return (
    <WorkspacePanel title="Ringkasan per titik" bodyClassName="border-t p-0 sm:p-0">
      <Table aria-label="Statistik kecepatan per titik" className="ops-comparison-table text-xs sm:text-[13px] [&_:is(th,td):first-child]:pl-4 [&_:is(th,td):last-child]:pr-4 sm:[&_:is(th,td):first-child]:pl-5 sm:[&_:is(th,td):last-child]:pr-5">
        <TableHeader className="ops-table-head">
          <TableRow>
            <TableHead>Titik</TableHead>
            <TableHead>Kendaraan</TableHead>
            <TableHead>Rata-rata</TableHead>
            <TableHead>P85</TableHead>
            <TableHead>Di atas batas</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {points.map(({ point, summary }) => (
            <TableRow key={point.id}>
              <th scope="row" className="px-2 py-3 text-left font-medium">
                {mayOpenPoint ? <PageLink module="titik" id={point.id} className={textLink}>{point.name}</PageLink> : point.name}
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{point.id}</span>
              </th>
              <TableCell>{num(summary.count)}</TableCell>
              <TableCell>{km(summary.avg)}</TableCell>
              <TableCell>{km(summary.p85)}</TableCell>
              <TableCell>{pct(summary.over)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </WorkspacePanel>
  )
}

export function StatisticsPage({ data, user, search, setSearch }: WorkspacePageProps) {
  const records = filterRecords(data.records, { point: search.point, from: search.from, to: search.to })
  const points = data.points.filter(point => !search.point || search.point === point.id)
    .map(point => ({ point, summary: metrics(records.filter(record => record.point === point.id)) }))
  const pointLabel = points.find(({ point }) => point.id === search.point)?.point.name ?? search.point ?? "Semua titik"
  const periodLabel = [search.from && `Dari ${date(search.from)}`, search.to && `Sampai ${date(search.to)}`].filter(Boolean).join(" · ") || "Seluruh periode"
  const mayExport = canManage(user.role, "statistik", data.permissions)
  return (
    <div className="ops-page @container">
      <FilterForm fields={["point", "from", "to"]} search={search} setSearch={setSearch}>
        <PointField points={data.points} value={search.point} />
        <DateField label="Dari" name="from" value={search.from} />
        <DateField label="Sampai" name="to" value={search.to} />
      </FilterForm>
      <WorkspacePanel title="Ringkasan kecepatan" description={`${pointLabel} · ${periodLabel}`}
        actions={mayExport && <ExportActions rowCount={records.length} getDocument={() => statisticsExport(records, points, search)} />}
        bodyClassName="pb-1 sm:pb-1 [&>dl]:border-b-0"
      >
        <MetricCards records={records} compact />
      </WorkspacePanel>
      {records.length ? <>
        <HourlyVolume records={records} />
        <div className="grid min-w-0 gap-3 @min-[50rem]:grid-cols-2"><SpeedDistribution records={records} /><DailyTrend records={records} /></div>
      </> : <EmptyRows>Tidak ada deteksi pada periode ini. Sesuaikan tanggal atau pilih titik lain.</EmptyRows>}
      {points.length > 0 && <PointSummary points={points} mayOpenPoint={canAccess(user.role, "titik", data.permissions)} />}
    </div>
  )
}
