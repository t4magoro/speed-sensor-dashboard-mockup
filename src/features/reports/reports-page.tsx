import type { FormEvent } from 'react'
import { Printer } from 'lucide-react'
import { ExportActions } from '@/shared/export/export-actions'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { canManage } from '@/domain/access'
import { date, day, metrics, num, type Detection } from '@/domain/model'
import type { ExportDocument } from '@/shared/export/document'
import { WorkspacePanel } from '@/shared/workspace/workspace-panel'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { EmptyRows, km, MetricCards, pct } from '../monitoring/monitoring-components'
import '../monitoring/monitoring.css'

function range(anchor: string, monthly: boolean) {
  const start = new Date(`${anchor}T00:00:00Z`)
  const end = new Date(start)
  if (monthly) {
    start.setUTCDate(1)
    end.setUTCMonth(end.getUTCMonth() + 1, 0)
  } else {
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
    end.setTime(start.getTime() + 6 * 86_400_000)
  }
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)] as const
}

export function ReportsPage({ data, user, search, setSearch }: WorkspacePageProps) {
  const monthly = search.period === 'monthly' || search.period === 'month'
  const anchor = search.anchor ?? day(data.now)
  const [from, to] = range(anchor, monthly)
  const point = data.points.find(point => point.id === search.point)
  const rows = data.records.filter(row => (!point || row.point === point.id) && day(row.time) >= from && day(row.time) <= to)
  const summary = (point ? [point] : data.points).map(site => ({ site, value: metrics(rows.filter(row => row.point === site.id)) }))
  const daily = new Map<string, Detection[]>()
  for (const record of rows) {
    const key = day(record.time)
    if (!daily.has(key)) daily.set(key, [])
    daily.get(key)?.push(record)
  }
  const trend = [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([key, records]) => ({ key, count: records.length, value: metrics(records).over ?? 0 }))
  const mayExport = canManage(user.role, 'laporan', data.permissions)
  const title = `Laporan kecepatan ${monthly ? 'bulanan' : 'mingguan'}`

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSearch({ period: String(form.get('period')), anchor: String(form.get('anchor')), point: String(form.get('point')) || undefined })
  }

  function reportExport(): ExportDocument {
    const overview = metrics(rows)
    const columns = ['Kendaraan', 'Rata-rata km/j', 'P85 km/j', 'Di atas batas %']
    return {
      filename: `laporan-kecepatan-${from}`,
      title,
      metadata: [
        ['Periode (WIB)', `${from} s.d. ${to}`],
        ['Titik', point ? `${point.id} · ${point.name}` : 'Semua titik'],
      ],
      tables: [
        {
          title: 'Ringkasan per titik',
          headers: ['Periode awal WIB', 'Periode akhir WIB', 'Titik', ...columns],
          rows: summary.map(({ site, value }) => [from, to, `${site.id} ${site.name}`, value.count, value.avg, value.p85, value.over]),
        },
        { title: 'Ringkasan periode', headers: columns, rows: [[overview.count, overview.avg, overview.p85, overview.over]] },
        {
          title: 'Tren harian',
          headers: ['Tanggal (WIB)', 'Kendaraan', 'Di atas batas (%)'],
          rows: trend.map(entry => [entry.key, entry.count, entry.value]),
        },
      ],
    }
  }

  return (
    <article className={`@container grid min-w-0 gap-4
      print:block print:text-foreground print:[print-color-adjust:exact]
      print:[--card:#fff] print:[--foreground:#17231b] print:[--muted-foreground:#405247]
      print:[--border:#d5dfd7] print:[--muted:#edf3ee] print:[--accent:#edf3ee] print:[--primary:#246345]
      print:[&_[data-slot=card]]:border-0 print:[&_[data-slot=card]]:rounded-none
      print:[&_:is([data-slot=card-header],[data-slot=card-content])]:px-0 print:[&_[data-slot=card-header]]:break-after-avoid
      print:[&_[data-slot=scroll-area-viewport]>div]:block!`}>
      <WorkspacePanel
        title={title}
        description={<>{date(from)} sampai {date(to)} WIB <span aria-hidden="true">·</span> {point ? `${point.name} (${point.id})` : 'Semua titik'} <span aria-hidden="true">·</span> Data contoh</>}
        actions={mayExport && <ExportActions rowCount={rows.length} className="max-w-full max-sm:[&_button]:min-h-10" getDocument={reportExport}>
          <Button type="button" size="sm" variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Cetak / Simpan PDF</Button>
        </ExportActions>}
        className="print:break-inside-avoid"
        bodyClassName="pb-0 sm:pb-0"
      >
        <form aria-label="Filter laporan" onSubmit={apply} key={`${anchor}/${monthly}/${point?.id}`} className="print-hide grid grid-cols-2 items-end gap-3 border-t py-3 sm:flex sm:flex-wrap">
          <Field className="min-w-0 gap-1.5 sm:w-32">
            <FieldLabel htmlFor="report-period" className="text-xs">Periode</FieldLabel>
            <NativeSelect id="report-period" name="period" wrapperClassName="w-full" className="max-sm:min-h-11 max-sm:text-base" defaultValue={monthly ? 'monthly' : 'weekly'}>
              <NativeSelectOption value="weekly">Mingguan</NativeSelectOption>
              <NativeSelectOption value="monthly">Bulanan</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field className="min-w-0 gap-1.5 sm:w-40">
            <FieldLabel htmlFor="report-anchor" className="text-xs">Tanggal acuan</FieldLabel>
            <Input id="report-anchor" name="anchor" type="date" defaultValue={anchor} className="min-w-0 max-sm:min-h-11" required />
          </Field>
          <div className="col-span-2 flex items-end gap-3 sm:contents">
            <Field className="min-w-0 flex-1 gap-1.5 sm:w-48 sm:flex-none">
              <FieldLabel htmlFor="report-point" className="text-xs">Titik pantau</FieldLabel>
              <NativeSelect id="report-point" name="point" wrapperClassName="w-full" className="max-sm:min-h-11 max-sm:text-base" defaultValue={point?.id ?? ''}>
                <NativeSelectOption value="">Semua titik</NativeSelectOption>
                {data.points.map(site => <NativeSelectOption key={site.id} value={site.id}>{site.name}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
            <Button type="submit" className="max-sm:min-h-11">Terapkan</Button>
          </div>
        </form>
        <div className="[&>dl]:border-b-0 print:[&>dl]:grid-cols-4 print:[&>dl]:border-b">
          <MetricCards records={rows} compact />
        </div>
      </WorkspacePanel>
      {rows.length ? (
        <div className="grid min-w-0 items-start gap-4 @min-[56rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] print:block">
          <WorkspacePanel title="Ringkasan per titik" bodyClassName="p-0 sm:p-0">
            <Table aria-label="Ringkasan per titik" className="ops-comparison-table min-w-[20rem] text-xs sm:min-w-[29rem] sm:text-sm print:min-w-0 print:text-xs">
              <TableHeader className="ops-table-head">
                <TableRow>
                  <TableHead scope="col" className="pl-4 sm:pl-5 print:pl-2">Titik</TableHead>
                  <TableHead scope="col">Kendaraan</TableHead>
                  <TableHead scope="col">Rata-rata</TableHead>
                  <TableHead scope="col">P85</TableHead>
                  <TableHead scope="col" className="pr-4 sm:pr-5 print:pr-2">Di atas batas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{summary.map(({ site, value }) => (
                <TableRow key={site.id} className="print:break-inside-avoid">
                  <th scope="row" className="py-2.5 pr-2 pl-4 text-left font-medium sm:pl-5 print:pl-2">
                    {site.name}<span className="block text-xs font-normal text-muted-foreground">{site.id}</span>
                  </th>
                  <TableCell>{num(value.count)}</TableCell>
                  <TableCell>{km(value.avg)}</TableCell>
                  <TableCell>{km(value.p85)}</TableCell>
                  <TableCell className="pr-4 sm:pr-5 print:pr-2">{pct(value.over)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </WorkspacePanel>
          <WorkspacePanel title="Tren harian di atas batas">
            <ol aria-label="Persentase kendaraan di atas batas per hari" className="divide-y border-t">
              {trend.map(entry => <li key={entry.key} className="grid grid-cols-[5.75rem_minmax(0,1fr)_3.5rem] items-center gap-3 py-2.5 text-sm print:break-inside-avoid print:text-xs">
                <time dateTime={entry.key} className="text-muted-foreground tabular-nums">{date(entry.key)}</time>
                <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="block h-full rounded-full bg-primary" style={{ width: `${entry.value}%` }} /></span>
                <strong className="text-right font-semibold tabular-nums">{pct(entry.value)}</strong>
              </li>)}
            </ol>
          </WorkspacePanel>
        </div>
      ) : <EmptyRows>Tidak ada rekaman pada periode ini. Ubah tanggal acuan atau pilih titik lain.</EmptyRows>}
    </article>
  )
}
