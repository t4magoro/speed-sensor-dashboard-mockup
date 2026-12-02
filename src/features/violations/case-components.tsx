import { ChevronRight, Search } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty as EmptyState, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { date, time, type CaseStatus, type WorkspaceSnapshot, type Detection, type Violation } from '@/domain/model'
import { PageLink } from '@/app/workspace/link'
import type { WorkspacePageProps } from '@/app/workspace/types'
import type { WorkspaceSearch } from '@/app/workspace/search'
import { caseKinds } from './violation-list'

const statusTones: Record<CaseStatus, string> = {
  Baru: 'border-status-warning-border bg-status-warning text-status-warning-foreground',
  Ditinjau: 'border-status-info-border bg-status-info text-status-info-foreground',
  Ditandai: 'border-primary/15 bg-accent text-accent-foreground',
  Diabaikan: 'border-border bg-muted text-muted-foreground',
}
export const panel = 'min-w-0 gap-0 rounded-lg py-0 shadow-none'
export const pad = 'p-4 sm:p-5'
export const help = 'text-sm text-muted-foreground'
export const fieldStyle = 'h-9 bg-card max-sm:min-h-10'
export const selectWidth = 'w-full min-w-0'
export const splitPanels = 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.4fr)]'

export function caseKind(row: Detection | undefined) {
  return row?.flags.map((flag) => caseKinds[flag]).join(' · ') || 'Pelanggaran'
}

export function recordIndex(data: WorkspaceSnapshot) {
  return new Map(data.records.map((row) => [row.id, row]))
}

export function pointName(data: WorkspaceSnapshot, id: string) {
  return data.points.find((point) => point.id === id)?.name ?? id
}

export function StatusBadge({ status }: { status: CaseStatus }) {
  return <Badge variant="outline" className={statusTones[status]}>{status}</Badge>
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <EmptyState className="items-start border bg-muted/50 p-4 text-left md:p-4">
    <EmptyHeader className="items-start gap-1 text-left"><EmptyTitle className="text-sm font-semibold">{title}</EmptyTitle>
      {children && <EmptyDescription>{children}</EmptyDescription>}
    </EmptyHeader>
  </EmptyState>
}

export function FilterField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <Field className="grid min-w-0 content-start gap-1.5 max-sm:[&_select]:min-h-10"><FieldLabel htmlFor={id} className="text-xs font-semibold">{label}</FieldLabel>{children}</Field>
}

export function CaseFilters({ data, search, setSearch, repeat = false }: Pick<WorkspacePageProps, 'data' | 'search' | 'setSearch'> & { repeat?: boolean }) {
  const [failure, setFailure] = useState('')
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const get = (name: string) => String(form.get(name) ?? '') || undefined
    const from = get('from'), to = get('to')
    if (from && to && from > to) {
      setFailure('Tanggal mulai harus sebelum atau sama dengan tanggal akhir.')
      return
    }
    setFailure('')
    setSearch({ point: get('point'), from, to, kind: get('kind'), target: get('target')?.trim() || undefined, status: search.status, sort: search.sort })
  }
  const active = search.point || search.from || search.to || search.status || search.kind || search.target
  return <Card className={`${panel} p-3 sm:p-4`}>
    <form aria-label={repeat ? 'Filter pelanggar berulang' : 'Filter kasus'} onSubmit={apply}
      className="grid min-w-0 grid-cols-2 items-end gap-3 sm:grid-cols-4 xl:flex xl:flex-wrap xl:[&>[data-slot=field]]:w-34">
      {!repeat && <div className="col-span-2 min-w-0 xl:min-w-44 xl:flex-1">
        <FilterField id="case-target" label="ID kasus atau plat">
          <div className="relative min-w-0">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="case-target" type="search" name="target" className={`${fieldStyle} pl-9`} placeholder="PLG-104 atau ZZ 2041 HS"
              defaultValue={search.target ?? ''} maxLength={100} autoComplete="off" spellCheck={false} />
          </div>
        </FilterField>
      </div>}
      <div className="col-span-2 min-w-0 xl:w-44">
        <FilterField id="case-point" label="Titik pantau"><NativeSelect id="case-point" name="point" wrapperClassName={selectWidth} defaultValue={search.point ?? ''}>
          <NativeSelectOption value="">Semua titik</NativeSelectOption>
          {data.points.map((point) => <NativeSelectOption key={point.id} value={point.id}>{point.id} · {point.name}</NativeSelectOption>)}
        </NativeSelect></FilterField>
      </div>
      <FilterField id="case-from" label="Dari"><Input id="case-from" type="date" name="from" className={fieldStyle} defaultValue={search.from ?? ''} /></FilterField>
      <FilterField id="case-to" label="Sampai"><Input id="case-to" type="date" name="to" className={fieldStyle} defaultValue={search.to ?? ''} /></FilterField>
      {!repeat &&
        <FilterField id="case-kind" label="Jenis"><NativeSelect id="case-kind" name="kind" wrapperClassName={selectWidth} defaultValue={search.kind ?? ''}>
          <NativeSelectOption value="">Semua jenis</NativeSelectOption>
          <NativeSelectOption value="speed">{caseKinds.speed}</NativeSelectOption><NativeSelectOption value="wrong">{caseKinds.wrong}</NativeSelectOption>
        </NativeSelect></FilterField>
      }
      <div className="col-span-2 flex flex-wrap items-center gap-2">
        <Button variant={repeat ? 'default' : 'outline'} type="submit" className="max-sm:min-h-10">Terapkan</Button>
        {active && <Button variant="ghost" type="button" className="max-sm:min-h-10" onClick={() => { setFailure(''); setSearch(repeat ? {} : { sort: search.sort }) }}>Hapus filter</Button>}
      </div>
      {failure && <FieldError className="col-span-full basis-full">{failure}</FieldError>}
    </form>
  </Card>
}

export function CaseRows({ entries, data, records, search, selected, mayOpenCase }: {
  entries: Violation[]; data: WorkspaceSnapshot; records: Map<string, Detection>; search?: WorkspaceSearch; selected?: string; mayOpenCase: boolean
}) {
  const rowClass = 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 sm:px-4'
  return <ol className="divide-y divide-border">
    {entries.map((entry) => {
      const active = entry.id === selected
      const row = <>
        <span className="grid min-w-0 gap-1">
          <strong className="text-sm leading-tight">{pointName(data, entry.point)}</strong>
          <span className="text-xs text-muted-foreground">{entry.id} · {caseKind(records.get(entry.recordId))}</span>
          {active && <span className="sr-only">Kasus terpilih</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className="grid justify-items-end gap-1 text-right">
            <time dateTime={entry.time} className="numbers text-xs text-muted-foreground">{date(entry.time)}<span className="sr-only">, </span><span className="block lg:inline"><span aria-hidden="true" className="hidden lg:inline"> · </span>{time(entry.time)} WIB</span></time>
            <StatusBadge status={entry.status} />
          </span>
          {mayOpenCase && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        </span>
      </>
      return <li key={entry.id}>
        {mayOpenCase ? (
          <PageLink module="pelanggaran" id={entry.id} search={search} aria-current={active ? 'page' : undefined}
            className={`${rowClass} outline-offset-[-2px] hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring ${active ? 'bg-accent' : ''}`}>{row}</PageLink>
        ) : <div className={rowClass}>{row}</div>}
      </li>
    })}
  </ol>
}
