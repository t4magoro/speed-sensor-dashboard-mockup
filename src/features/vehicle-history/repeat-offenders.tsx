import { ChevronRight, History, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty as EmptyState, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { canAccess } from '@/domain/access'
import { date, num, plateKey, time, type Violation } from '@/domain/model'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { WorkspacePanel } from '@/shared/workspace/workspace-panel'
import { CaseFilters, CaseRows, Empty, recordIndex } from '../violations/case-components'
import { caseScope } from '../violations/violation-list'

type RepeatSort = 'count' | 'latest' | 'plate'

export function RepeatOffenders({ data, user, search, setSearch }: WorkspacePageProps) {
  const [sort, setSort] = useState<RepeatSort>('count')
  const [plate, setPlate] = useState('')
  const historyHeading = useRef<HTMLHeadingElement>(null)
  const historyTrigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (plate) historyHeading.current?.focus()
    else historyTrigger.current?.focus()
  }, [plate])

  const records = recordIndex(data)
  const mayOpenCase = canAccess(user.role, 'pelanggaran', data.permissions)
  const grouped = new Map<string, Violation[]>()
  for (const entry of caseScope(data.cases, search)) {
    if (entry.status !== 'Ditandai' || !entry.verifiedPlate) continue
    const key = plateKey(entry.verifiedPlate)
    const group = grouped.get(key) ?? []
    if (!group.some(({ recordId }) => recordId === entry.recordId)) group.push(entry)
    grouped.set(key, group)
  }
  const offenders = [...grouped].filter(([, entries]) => entries.length >= 2).sort(([, left], [, right]) => {
    const recent = right[0].time.localeCompare(left[0].time)
    if (sort === 'latest') return recent
    if (sort === 'plate') return left[0].verifiedPlate.localeCompare(right[0].verifiedPlate)
    return right.length - left.length || recent
  })
  const selected = offenders.find(([key]) => key === plate)?.[1]
  const latest = selected?.[0]

  return <div className="grid min-w-0 gap-4">
    <CaseFilters key={[search.point, search.from, search.to].join('|')} data={data} search={search} setSearch={setSearch} repeat />
    <div className={`grid min-w-0 items-start gap-4 ${offenders.length ? 'lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)]' : ''}`}>
      <WorkspacePanel title="Plat dengan pelanggaran berulang"
        description={`${num(offenders.length)} plat · Minimal dua kasus ditandai per plat`}
        actions={offenders.length > 0 && <div className="flex items-center gap-2">
          <FieldLabel htmlFor="repeat-sort" className="text-xs">Urutkan</FieldLabel>
          <NativeSelect id="repeat-sort" size="sm" className="max-sm:min-h-10" value={sort} onChange={(event) => setSort(event.target.value as RepeatSort)}>
            <NativeSelectOption value="count">Kasus terbanyak</NativeSelectOption>
            <NativeSelectOption value="latest">Kejadian terbaru</NativeSelectOption>
            <NativeSelectOption value="plate">Nomor plat</NativeSelectOption>
          </NativeSelect>
        </div>}
        className={`overflow-hidden ${selected ? 'max-lg:hidden' : ''}`}
        bodyClassName={offenders.length ? 'p-0 sm:p-0' : undefined}>
        {offenders.length ? <ul className="divide-y divide-border border-t">
          {offenders.map(([key, entries]) => {
            const recent = entries[0]
            const active = key === plate
            return <li key={key}>
              <Button type="button" variant="ghost" aria-expanded={active} aria-controls="repeat-history"
                aria-label={`Lihat riwayat ${recent.verifiedPlate}`} aria-describedby={`repeat-date-${key} repeat-count-${key}`}
                className="h-auto min-h-14 w-full justify-start gap-3 rounded-none px-4 py-2.5 text-left whitespace-normal focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring aria-expanded:bg-accent aria-expanded:text-accent-foreground sm:px-5"
                onClick={(event) => { historyTrigger.current = event.currentTarget; setPlate(active ? '' : key) }}>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="numbers wrap-break-word">{recent.verifiedPlate}</strong>
                  <time dateTime={recent.time} id={`repeat-date-${key}`} className="numbers text-xs font-normal text-muted-foreground">Terakhir {date(recent.time)}</time>
                </span>
                <Badge variant="outline" id={`repeat-count-${key}`} className="numbers bg-background">{num(entries.length)} kasus</Badge>
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </Button>
            </li>
          })}
        </ul> : <Empty title="Tidak ada plat berulang pada periode ini">Ubah titik pantau atau rentang tanggal untuk melihat kasus lain.</Empty>}
      </WorkspacePanel>
      {offenders.length > 0 && <div id="repeat-history" className={selected ? 'min-w-0' : 'hidden min-w-0 lg:block'}>
        {selected && latest ? <Card role="region" aria-labelledby="repeat-history-heading" className="min-w-0 gap-0 overflow-hidden rounded-xl border-primary/25 py-0 shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b bg-accent/35 px-4 py-3 sm:px-5 sm:py-4">
            <div className="grid min-w-0 gap-1">
              <h2 id="repeat-history-heading" ref={historyHeading} tabIndex={-1} className="scroll-mt-20 rounded-sm text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Riwayat <span className="numbers wrap-break-word">{latest.verifiedPlate}</span></h2>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">{num(selected.length)} kasus ditandai · Terakhir <time dateTime={latest.time}>{date(latest.time)} · {time(latest.time)} WIB</time></p>
            </div>
            <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-10" onClick={() => setPlate('')}><X aria-hidden="true" />Tutup riwayat</Button>
          </div>
          <CaseRows entries={selected} data={data} records={records} mayOpenCase={mayOpenCase} />
        </Card> : <WorkspacePanel title="Riwayat pelanggaran">
          <EmptyState className="min-h-40 gap-3 border bg-muted/35 p-4 md:p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="mb-0 bg-accent text-accent-foreground"><History className="size-5" aria-hidden="true" /></EmptyMedia>
              <EmptyTitle className="text-sm font-semibold">Pilih nomor plat</EmptyTitle>
              <EmptyDescription>Lihat kejadian yang ditandai untuk plat terpilih.</EmptyDescription>
            </EmptyHeader>
          </EmptyState>
        </WorkspacePanel>}
      </div>}
    </div>
  </div>
}
