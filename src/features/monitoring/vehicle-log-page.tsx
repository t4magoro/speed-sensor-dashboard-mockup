import { useId } from "react"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { canAccess, canManage } from "@/domain/access"
import { date, num, time } from "@/domain/model"
import { PageLink } from "@/app/workspace/link"
import type { WorkspacePageProps } from "@/app/workspace/types"
import { WorkspacePanel } from "@/shared/workspace/workspace-panel"
import { BackLink, DateField, DetectionStatus, Facts, FilterForm, PointField, SelectField, textLink, touchLink } from "./monitoring-components"
import { speedStates } from "./monitoring-data"
import { VehicleTable, vehicleLogOrderLabels } from "./vehicle-log-table"

function SpeedField({ name, label, value }: { name: string; label: string; value?: string }) {
  const id = useId()
  return (
    <Field className="grid w-full min-w-0 gap-1 sm:w-24">
      <FieldLabel htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</FieldLabel>
      <Input id={id} type="number" name={name} min="0" step="0.1" placeholder="—" defaultValue={value ?? ""} className="h-10 border-input-outline bg-background px-2.5 font-normal sm:h-9" />
    </Field>
  )
}

export function LogPage({ data, user, search, setSearch }: WorkspacePageProps) {
  const mayExport = canManage(user.role, "log", data.permissions)
  return (
    <div className="ops-page">
      <FilterForm
        fields={["point", "from", "to", "min", "max", "direction", "state", "sort"]}
        search={search}
        setSearch={setSearch}
        advanced={<>
          <SelectField label="Arah" name="direction" value={search.direction} options={[["", "Semua arah"], ["Menuju", "Menuju"], ["Menjauh", "Menjauh"]]} />
          <SelectField label="Keadaan" name="state" value={search.state} options={[["", "Semua keadaan"], ...Object.values(speedStates).map(label => [label, label] as const)]} />
          <SpeedField label="Min. km/j" name="min" value={search.min} />
          <SpeedField label="Maks. km/j" name="max" value={search.max} />
          <SelectField label="Urutan" name="sort" value={search.sort ?? "new"} options={Object.entries(vehicleLogOrderLabels)} />
        </>}
      >
        <PointField points={data.points} value={search.point} />
        <DateField label="Dari" name="from" value={search.from} />
        <DateField label="Sampai" name="to" value={search.to} />
      </FilterForm>
      <VehicleTable records={data.records} points={data.points} search={search} setSearch={setSearch} mayExport={mayExport} />
    </div>
  )
}

export function LogDetail({ id, data, user, search }: WorkspacePageProps) {
  const record = data.records.find(item => item.id === id)
  if (!record) return null
  const point = data.points.find(item => item.id === record.point)
  const incident = canAccess(user.role, "pelanggaran", data.permissions) && data.cases.find(item => item.recordId === record.id)
  const pointLabel = point ? `${point.id} · ${point.name}` : record.point
  const mayOpenPoint = point && canAccess(user.role, "titik", data.permissions)
  return (
    <div className="ops-page">
      <BackLink module="log" search={search}>Log kendaraan</BackLink>
      <WorkspacePanel
        title={record.id}
        description={<time dateTime={record.time} className="tabular-nums">{date(record.time)} · {time(record.time)} WIB</time>}
        actions={incident && <PageLink module="pelanggaran" id={incident.id} className={touchLink}>Buka pelanggaran</PageLink>}
      >
        <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(13rem,1fr)_minmax(0,2fr)]">
          <div className="grid gap-3 rounded-lg bg-muted/55 p-4">
            <dl className="grid gap-3">
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Kecepatan</dt>
                <dd className="mt-0.5 text-3xl leading-tight font-semibold tracking-tight tabular-nums">
                  {num(record.speed)} <span className="text-sm font-medium tracking-normal text-muted-foreground">km/j</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Batas / toleransi saat kejadian</dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums">{num(record.limit)} / {num(record.tolerance)} km/j</dd>
              </div>
            </dl>
            <DetectionStatus record={record} />
          </div>
          <Facts fields={[
            ["Titik", mayOpenPoint ? <PageLink module="titik" id={point.id} className={textLink}>{pointLabel}</PageLink> : pointLabel],
            ["Arah", record.direction],
            ["Lajur / track", `${record.lane ?? "—"} / ${record.track ?? "—"}`],
            ["Jarak", `${num(record.distance)} m`],
          ]} />
        </div>
      </WorkspacePanel>
    </div>
  )
}
