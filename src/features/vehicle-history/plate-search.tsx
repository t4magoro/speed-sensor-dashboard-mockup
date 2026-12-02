import { ScanSearch, Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { canAccess } from '@/domain/access'
import { date, normalizePlate, num, plateKey, time } from '@/domain/model'
import { PageLink } from '@/app/workspace/link'
import type { WorkspacePageProps } from '@/app/workspace/types'
import { WorkspacePanel } from '@/shared/workspace/workspace-panel'
import { CaseRows, recordIndex } from '../violations/case-components'
import { EvidenceView } from '../violations/case-evidence'

const examplePlate = 'ZZ 2041 HS'

export function PlateSearch({ data, user }: Pick<WorkspacePageProps, 'data' | 'user'>) {
  const [draft, setDraft] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [failure, setFailure] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const records = recordIndex(data)
  const query = plateKey(submitted)
  const matches = query ? data.cases.filter((entry) => plateKey(entry.verifiedPlate) === query) : []
  const latest = matches[0]
  const mayOpenCase = canAccess(user.role, 'pelanggaran', data.permissions)

  function searchPlate(value: string) {
    const formatted = normalizePlate(value)
    if (!/^[A-Z0-9 ]{4,16}$/.test(formatted)) {
      setFailure(formatted ? 'Gunakan 4–16 huruf, angka, atau spasi untuk nomor plat.' : 'Masukkan nomor plat.')
      setSubmitted('')
      inputRef.current?.focus()
      return
    }
    setFailure('')
    setDraft(formatted)
    setSubmitted(formatted)
  }

  return <div className="grid min-w-0 gap-4">
    <WorkspacePanel title="Cari riwayat kendaraan" description="Pencarian memakai plat yang sudah diverifikasi.">
      <form noValidate aria-label="Cari plat" className="flex min-w-0 flex-wrap items-end gap-x-2.5 gap-y-2" onSubmit={(event) => { event.preventDefault(); searchPlate(draft) }}>
        <Field data-invalid={!!failure} className="min-w-0 basis-full gap-1.5 sm:w-80 sm:basis-auto">
          <FieldLabel htmlFor="lookup-plate">Nomor plat</FieldLabel>
          <Input ref={inputRef} id="lookup-plate" type="search" value={draft} placeholder={`Contoh: ${examplePlate}`} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={16}
            className="numbers h-11 bg-background text-base font-medium tracking-wide placeholder:font-normal placeholder:tracking-normal md:text-base" aria-invalid={!!failure} aria-describedby={failure ? 'plate-search-error' : undefined}
            onChange={(event) => { setDraft(event.target.value); setFailure('') }} />
        </Field>
        <Button type="submit" size="lg" className="h-11 max-sm:flex-1"><Search aria-hidden="true" />Cari plat</Button>
        <Button type="button" variant="outline" size="lg" className="h-11 max-sm:flex-1" onClick={() => searchPlate(examplePlate)}>Pakai plat contoh</Button>
        {failure && <FieldError id="plate-search-error" className="basis-full">{failure}</FieldError>}
      </form>
    </WorkspacePanel>
    <p role="status" className="sr-only">{submitted && `${num(matches.length)} kejadian untuk plat ${submitted}`}</p>
    {submitted && !latest && !failure && <Empty className="min-h-44 gap-3 border bg-muted/35 p-5 md:p-8">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="mb-0 bg-accent text-accent-foreground"><ScanSearch className="size-5" aria-hidden="true" /></EmptyMedia>
        <EmptyTitle className="text-base font-semibold">Plat tidak ditemukan</EmptyTitle>
        <EmptyDescription>Tidak ada kejadian dengan plat <strong className="numbers wrap-break-word text-foreground">{submitted}</strong>. Periksa nomor plat dan coba lagi.</EmptyDescription>
      </EmptyHeader>
    </Empty>}
    {latest && <div className={`grid min-w-0 items-start gap-4 ${mayOpenCase ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]' : ''}`}>
      <WorkspacePanel title={<>Riwayat <span className="numbers">{latest.verifiedPlate}</span></>}
        description={<>{num(matches.length)} kejadian · Terakhir <time dateTime={latest.time}>{date(latest.time)}</time></>}
        actions={<Badge variant="secondary">Plat terverifikasi</Badge>} className="overflow-hidden" bodyClassName="border-t p-0 sm:p-0">
        <CaseRows data={data} records={records} entries={matches} mayOpenCase={mayOpenCase} />
      </WorkspacePanel>
      {mayOpenCase && <WorkspacePanel title="Bukti terbaru" description={<time dateTime={latest.time}>{date(latest.time)} · {time(latest.time)} WIB</time>}
        actions={<Button variant="outline" size="sm" asChild className="max-sm:min-h-10"><PageLink module="pelanggaran" id={latest.id}>Buka kasus {latest.id}</PageLink></Button>}>
        <EvidenceView entry={latest} />
      </WorkspacePanel>}
    </div>}
  </div>
}
