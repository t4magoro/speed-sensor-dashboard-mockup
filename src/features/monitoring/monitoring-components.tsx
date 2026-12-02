import { useId, useState, type FormEvent, type ReactNode } from "react"
import { ArrowLeft, ChevronDown, SlidersHorizontal } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Empty, EmptyDescription } from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { metrics, num, status, type Detection, type Point } from "@/domain/model"
import { PageLink } from "@/app/workspace/link"
import type { WorkspaceSearch } from "@/app/workspace/search"

export type Option = readonly [value: string, label: string]
export type Tone = "good" | "warn" | "bad" | "neutral"

export const touchLink = buttonVariants({ variant: "outline", size: "sm", className: "min-h-7 text-xs max-sm:min-h-9" })
export const textLink = "font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

const tones: Record<Tone, string> = {
  good: "border-status-good-border bg-status-good text-status-good-foreground",
  warn: "border-status-warning-border bg-status-warning text-status-warning-foreground",
  bad: "border-status-danger-border bg-status-danger text-status-danger-foreground",
  neutral: "border-border bg-muted text-muted-foreground",
}

export const km = (value: number | null | undefined) => value == null ? "—" : `${num(value)} km/j`
export const pct = (value: number | null | undefined) => value == null ? "—" : `${num(value)}%`

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <Badge variant="outline" className={`h-auto min-h-4 px-1.5 py-0 text-[11px] leading-4 font-medium ${tones[tone]}`}>{children}</Badge>
}

export function NetworkBadge({ point }: { point: Point }) {
  return <StatusBadge tone={point.online ? "good" : "warn"}>{point.online ? "Online" : "Offline"}</StatusBadge>
}

export function RadarBadge({ point }: { point: Point }) {
  const tone = point.radar === "Gangguan" ? "bad" : point.radar === "Siaga" ? "warn" : "good"
  return <StatusBadge tone={tone}>{point.radar}</StatusBadge>
}

export function DetectionStatus({ record }: { record: Detection }) {
  const speedState = status(record)
  return <div className="flex flex-col items-start gap-1"><StatusBadge tone={speedState.tone}>{speedState.label}</StatusBadge>{record.flags.includes("wrong") && <StatusBadge tone="bad">Melawan arah</StatusBadge>}</div>
}

export function MetricCards({ records, compact = false }: { records: Detection[]; compact?: boolean }) {
  const { count, avg, p85, over } = metrics(records)
  const items = [["Kendaraan", count, ""], ["Rata-rata", avg, "km/j"], ["P85", p85, "km/j"], ["Di atas batas", over, "%"]] as const
  if (compact) return (
    <dl aria-label="Angka ringkasan" className="grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
      {items.map(([label, value, unit]) => (
        <div key={label} className="min-w-0 bg-card px-3.5 py-3 sm:px-4">
          <dt title={label === "P85" ? "Persentil ke-85" : undefined} className="text-xs font-medium text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tracking-tight text-metric tabular-nums">{num(value)}{value != null && unit && <span className="ml-1 text-xs font-medium tracking-normal text-muted-foreground">{unit}</span>}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <dl aria-label="Angka ringkasan" className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(([label, value, unit]) => (
        <Card key={label} className="ops-metric-card gap-1 px-4 py-3 shadow-none first:border-primary/20 first:bg-accent/65 sm:py-4">
          <dt title={label === "P85" ? "Persentil ke-85" : undefined} className="text-xs font-medium text-muted-foreground">{label}</dt>
          <dd className="ops-metric-value font-semibold tracking-tight text-metric tabular-nums">
            {num(value)}{value != null && unit && <span className="ml-1 text-[11px] font-semibold tracking-normal text-foreground">{unit}</span>}
          </dd>
        </Card>
      ))}
    </dl>
  )
}

export function EmptyRows({ children }: { children: ReactNode }) {
  return <Empty className="border bg-muted/40 px-4 py-8 md:px-4 md:py-8"><EmptyDescription>{children}</EmptyDescription></Empty>
}

export function FilterForm({ children, advanced, fields, search, setSearch }: {
  children: ReactNode
  advanced?: ReactNode
  fields: readonly (keyof WorkspaceSearch)[]
  search: WorkspaceSearch
  setSearch: (next: WorkspaceSearch) => void
}) {
  const key = JSON.stringify(fields.map(field => search[field]))
  const [failure, setFailure] = useState<{ key: string; message: string }>()

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fieldsData = new FormData(event.currentTarget)
    const next = Object.fromEntries(fields.flatMap(field => {
      const value = fieldsData.get(String(field))
      return typeof value === "string" && value ? [[field, value]] : []
    })) as WorkspaceSearch
    if (next.from && next.to && next.from > next.to) {
      setFailure({ key, message: "Tanggal mulai harus sebelum atau sama dengan tanggal akhir." })
      return
    }
    if (next.min && next.max && Number(next.min) > Number(next.max)) {
      setFailure({ key, message: "Kecepatan minimum harus lebih kecil atau sama dengan kecepatan maksimum." })
      return
    }
    setFailure(undefined)
    setSearch(next)
  }

  return (
    <form aria-label="Filter data" className="print-hide min-w-0 rounded-xl border bg-card px-3.5 py-3 sm:px-5" onSubmit={apply}>
      <Collapsible className="grid gap-3">
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="ops-filter-fields" key={key}>{children}</div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {advanced && <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="group h-10 sm:h-9">
                <SlidersHorizontal aria-hidden="true" /> Filter lanjutan <ChevronDown aria-hidden="true" className="size-3.5 group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>}
            <Button type="button" variant="ghost" size="sm" className="h-10 text-muted-foreground sm:h-9" onClick={event => {
              event.currentTarget.form?.reset()
              setFailure(undefined)
              setSearch({})
            }}>Atur ulang</Button>
            <Button type="submit" size="sm" className="h-10 px-3.5 sm:h-9">Terapkan</Button>
          </div>
        </div>
        {advanced && <CollapsibleContent forceMount className="hidden border-t pt-3 data-[state=open]:block">
          <div className="ops-filter-fields" key={key}>{advanced}</div>
        </CollapsibleContent>}
        {failure?.key === key && <p role="alert" className="text-sm text-destructive">{failure.message}</p>}
      </Collapsible>
    </form>
  )
}

export function SelectField({ label, name, value, options, className = "" }: {
  label: string; name: string; value?: string; options: readonly Option[]; className?: string
}) {
  const id = useId()
  return (
    <Field className={`grid w-auto min-w-0 gap-1 ${className}`}>
      <FieldLabel htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</FieldLabel>
      <NativeSelect id={id} name={name} wrapperClassName="w-full min-w-0" defaultValue={value ?? ""} className="h-10 border-input-outline bg-background px-2.5 pr-8 py-1 font-normal sm:h-9">
        {options.map(([key, text]) => <NativeSelectOption key={key} value={key}>{text}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
  )
}

export function DateField({ label, name, value }: { label: string; name: string; value?: string }) {
  const id = useId()
  return <Field className="grid w-auto min-w-0 gap-1"><FieldLabel htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</FieldLabel><Input id={id} type="date" name={name} defaultValue={value ?? ""} className="h-10 min-w-0 border-input-outline bg-background px-2.5 font-normal sm:h-9" /></Field>
}

export function PointField({ points, value }: { points: Point[]; value?: string }) {
  return <SelectField label="Titik" name="point" value={value} className="w-[170px] max-w-full" options={[["", "Semua titik"], ...points.map(point => [point.id, `${point.id} · ${point.name}`] as const)]} />
}

export function BackLink({ module, search, children }: { module: string; search?: WorkspaceSearch; children: ReactNode }) {
  return <PageLink module={module} search={search} className={`inline-flex min-h-9 w-fit items-center gap-1.5 text-sm ${textLink}`}><ArrowLeft className="size-4" aria-hidden="true" />{children}</PageLink>
}

export function Facts({ fields }: { fields: readonly (readonly [label: string, value: ReactNode])[] }) {
  return (
    <dl className="grid min-w-0 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([label, value]) => <div key={label} className="min-w-0 border-t border-border pt-2.5">
        <dt className="mb-1 text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-semibold break-words tabular-nums">{value}</dd>
      </div>)}
    </dl>
  )
}
