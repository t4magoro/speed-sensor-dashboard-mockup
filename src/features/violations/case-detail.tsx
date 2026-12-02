import { useForm } from '@tanstack/react-form'
import { ArrowDown, Camera, ChevronRight, ClipboardList, ExternalLink, History } from 'lucide-react'
import { useRef, useState } from 'react'
import { z } from 'zod'
import { ExportActions } from '@/shared/export/export-actions'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { date, normalizePlate, num, plateKey, time, type WorkspaceSnapshot, type Detection, type Violation } from '@/domain/model'
import type { RepositoryCommand } from '@/data/repository'
import { PageLink } from '@/app/workspace/link'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { caseKind, FilterField, help, pad, panel, pointName, selectWidth, StatusBadge } from './case-components'
import { evidenceLabels, EvidenceView, plateOnPhoto } from './case-evidence'

const textArea = 'max-h-52 resize-y bg-card'

function zodError(errors: readonly unknown[]) {
  return errors.flatMap((error) => typeof error === 'object' && error && 'message' in error ? [String(error.message)] : typeof error === 'string' ? [error] : [])[0]
}

function ErrorText({ id, errors }: { id: string; errors: readonly unknown[] }) {
  const message = zodError(errors)
  return <FieldError id={id} className="text-xs">{message}</FieldError>
}

type SendReview = (values: Omit<Extract<RepositoryCommand, { type: 'review' }>, 'type' | 'id'>) => Promise<boolean>
type ReviewDecision = 'Ditinjau' | 'Ditandai' | 'Diabaikan'

function reviewSchema(entry: Violation) {
  return z.object({
    plate: z.string().max(16, 'Gunakan maksimal 16 karakter untuk plat.'),
    unreadable: z.boolean(),
    note: z.string().max(300, 'Gunakan maksimal 300 karakter untuk catatan.'),
    decision: z.enum(['Ditinjau', 'Ditandai', 'Diabaikan']),
  }).superRefine((value, context) => {
    const verified = value.unreadable ? '' : normalizePlate(value.plate)
    const previous = entry.verifiedPlate || entry.originalPlate
    if (verified && !/^[A-Z0-9 ]{4,16}$/.test(verified)) {
      context.addIssue({ code: 'custom', path: ['plate'], message: 'Gunakan 4–16 huruf, angka, atau spasi untuk plat.' })
    }
    if (!verified && !value.unreadable && entry.verifiedPlate) {
      context.addIssue({ code: 'custom', path: ['plate'], message: 'Isi plat terverifikasi atau pilih Plat tidak terbaca.' })
    }
    const isCorrection = previous && (verified || entry.verifiedPlate) && plateKey(verified) !== plateKey(previous)
    if (!value.note.trim() && (isCorrection || value.decision !== 'Ditinjau')) {
      context.addIssue({ code: 'custom', path: ['note'], message: 'Isi catatan untuk koreksi plat atau keputusan akhir.' })
    }
  })
}

function ReviewForm({ entry, send, pending }: { entry: Violation; send: SendReview; pending: boolean }) {
  const form = useForm({
    defaultValues: { plate: entry.verifiedPlate, unreadable: entry.plateUnreadable ?? entry.evidence === 'unreadable', note: '', decision: 'Ditinjau' as ReviewDecision },
    validators: { onSubmit: reviewSchema(entry) },
    onSubmit: async ({ value }) => {
      const saved = await send({ status: value.decision, plate: value.unreadable ? '' : normalizePlate(value.plate) || undefined, note: value.note })
      if (saved) form.reset({ ...value, note: '' })
    },
  })
  return <form noValidate aria-labelledby="case-review" className="grid min-w-0 gap-4" onSubmit={(event) => { event.preventDefault(); void form.handleSubmit() }}>
    <fieldset className="grid min-w-0 items-start gap-4 @min-[625px]/case:grid-cols-2" disabled={pending}>
      <div className="grid min-w-0 gap-2.5">
      <form.Subscribe selector={(state) => state.values.unreadable} children={(unreadable) => <form.Field name="plate" children={(field) => <FilterField id="review-plate" label="Plat terverifikasi">
        <Input id="review-plate" type="text" value={field.state.value} autoComplete="off" maxLength={16} placeholder="Contoh ZZ 2041 HS"
          disabled={unreadable} onBlur={field.handleBlur} onChange={(event) => field.handleChange(event.target.value)}
          aria-invalid={!!field.state.meta.errors.length} aria-describedby={field.state.meta.errors.length ? 'review-plate-error' : undefined} />
        <ErrorText id="review-plate-error" errors={field.state.meta.errors} />
      </FilterField>} />} />
      <form.Field name="unreadable" children={(field) => <Field orientation="horizontal" className="min-h-9 gap-2">
        <Checkbox id="review-unreadable" disabled={pending} checked={field.state.value} onCheckedChange={value => field.handleChange(value === true)} />
        <FieldLabel htmlFor="review-unreadable" className="flex-1 cursor-pointer py-2 font-normal">Plat tidak terbaca</FieldLabel>
      </Field>} />
      <form.Field name="decision" children={(field) => <FilterField id="review-decision" label="Keputusan">
        <NativeSelect id="review-decision" value={field.state.value} wrapperClassName={selectWidth} onChange={(event) => field.handleChange(event.target.value as ReviewDecision)}>
          <NativeSelectOption value="Ditinjau">Tetap ditinjau</NativeSelectOption><NativeSelectOption value="Ditandai">Tandai pelanggaran</NativeSelectOption><NativeSelectOption value="Diabaikan">Abaikan kasus</NativeSelectOption>
        </NativeSelect>
      </FilterField>} />
      </div>
      <form.Field name="note" children={(field) => <FilterField id="review-note" label="Catatan tinjauan">
        <Textarea id="review-note" className={`${textArea} min-h-24 @min-[625px]/case:min-h-30`} rows={3} maxLength={300} value={field.state.value} onBlur={field.handleBlur} onChange={(event) => field.handleChange(event.target.value)}
          aria-invalid={!!field.state.meta.errors.length} aria-describedby={field.state.meta.errors.length ? 'review-note-help review-note-error' : 'review-note-help'} />
        <div className="flex items-start justify-between gap-2">
          <FieldDescription className="text-xs" id="review-note-help">Catatan wajib untuk koreksi plat dan keputusan akhir.</FieldDescription>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums" aria-hidden="true">{field.state.value.length}/300</span>
        </div>
        <ErrorText id="review-note-error" errors={field.state.meta.errors} />
      </FilterField>} />
    </fieldset>
    <div className="flex justify-end border-t pt-3">
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">{pending ? 'Menyimpan…' : 'Simpan tinjauan'}</Button>
    </div>
  </form>
}

function ReopenForm({ send, pending }: { send: SendReview; pending: boolean }) {
  const schema = z.object({ note: z.string().trim().min(1, 'Isi alasan sebelum membuka kembali kasus.').max(300) })
  const form = useForm({
    defaultValues: { note: '' },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => { await send({ status: 'Ditinjau', note: value.note }) },
  })
  return <form noValidate aria-label="Buka kembali kasus" className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void form.handleSubmit() }}>
    <form.Field name="note" children={(field) => <FilterField id="review-reopen" label="Alasan membuka kembali">
      <Textarea id="review-reopen" className={`${textArea} min-h-20`} rows={2} maxLength={300} disabled={pending} value={field.state.value} onBlur={field.handleBlur} onChange={(event) => field.handleChange(event.target.value)}
        aria-invalid={!!field.state.meta.errors.length} aria-describedby={field.state.meta.errors.length ? 'review-reopen-error' : undefined} />
      <ErrorText id="review-reopen-error" errors={field.state.meta.errors} />
    </FilterField>} />
    <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">{pending ? 'Membuka…' : 'Buka kembali'}</Button>
  </form>
}

function ReviewControls({ entry }: { entry: Violation }) {
  const mutation = useWorkspaceMutation()
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  const pending = mutation.isPending
  const send: SendReview = async (values) => {
    setFailure('')
    setMessage('')
    try {
      const result = await mutation.mutateAsync({ type: 'review', id: entry.id, ...values })
      setMessage(result.message)
      return true
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Tinjauan gagal disimpan. Coba lagi.')
      return false
    }
  }
  return <div className="grid gap-3">
    {entry.status === 'Baru' && <Button disabled={pending} className="justify-self-start" onClick={() => void send({ status: 'Ditinjau' })}>{pending ? 'Membuka…' : 'Mulai tinjau'}</Button>}
    {entry.status === 'Ditinjau' && <ReviewForm entry={entry} send={send} pending={pending} />}
    {(entry.status === 'Ditandai' || entry.status === 'Diabaikan') && <ReopenForm send={send} pending={pending} />}
    {failure && <Alert variant="destructive" className="border-destructive/35 bg-destructive/5"><AlertDescription>{failure}</AlertDescription></Alert>}
    {message && <Alert role="status" className="bg-accent px-3 py-2"><AlertDescription className="text-accent-foreground">{message}</AlertDescription></Alert>}
  </div>
}

export function CaseDetail({ entry, data, record, mayEdit, mayOpenLog }: { entry: Violation; data: WorkspaceSnapshot; record?: Detection; mayEdit: boolean; mayOpenLog: boolean }) {
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const location = pointName(data, entry.point)
  const timestamp = `${date(entry.time)}, ${time(entry.time)} WIB`
  const caseType = caseKind(record)
  const originalPlate = entry.source === 'LPR' ? entry.originalPlate || 'Tidak terbaca' : '—'
  const verifiedPlate = entry.verifiedPlate || (entry.plateUnreadable ? 'Tidak terbaca' : '—')
  const history = [...entry.audit].reverse()
  const fields = [
    ['Arah', record?.direction ?? '—'],
    ['Lajur', record?.lane == null ? '—' : num(record.lane)],
    ['Toleransi radar', record ? `${num(record.tolerance)} km/j` : '—'],
    ['Sumber plat', entry.source === 'LPR' ? 'Identifikasi otomatis (LPR)' : 'Baca manual (CCTV)'],
  ]
  return <section aria-labelledby="case-detail-heading" className="@container/case grid min-w-0 gap-4">
    <Card className={`${panel} ${pad} flex-row flex-wrap items-start justify-between gap-3`}>
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="case-detail-heading" className="text-xl leading-tight font-semibold tabular-nums sm:text-2xl">{entry.id}</h2>
          <StatusBadge status={entry.status} />
        </div>
        <p className="font-medium">{caseType}</p>
        <p className="text-xs text-muted-foreground"><span>{entry.point} · {location}</span><span aria-hidden="true"> / </span><time dateTime={entry.time}>{timestamp}</time></p>
      </div>
      {mayEdit && <div className="flex flex-wrap items-start gap-2">
        <Button type="button" size="sm" aria-controls="case-review-panel" onClick={() => {
          reviewHeading.current?.scrollIntoView({ block: 'start' })
          reviewHeading.current?.focus({ preventScroll: true })
        }}><ArrowDown aria-hidden="true" /> Ke tinjauan</Button>
        <ExportActions rowCount={1} getDocument={() => ({
        filename: `pelanggaran-${entry.id.toLowerCase()}`,
        title: `Detail pelanggaran ${entry.id}`,
        metadata: [['Titik pantau', `${entry.point} · ${location}`], ['Waktu (WIB)', timestamp], ['Jenis', caseType], ['Status', entry.status]],
        tables: [
          { title: 'Data kasus', headers: ['Kecepatan (km/j)', 'Batas (km/j)', 'Arah', 'Lajur', 'Sumber', 'Bacaan awal', 'Plat pada foto', 'Plat terverifikasi', 'Bukti foto'],
            rows: [[record?.speed ?? '—', record?.limit ?? '—', record?.direction ?? '—', record?.lane ?? '—', entry.source, originalPlate, plateOnPhoto(entry), verifiedPlate, evidenceLabels[entry.evidence]]] },
          ...(history.length ? [{ title: 'Riwayat tinjauan', headers: ['Waktu (WIB)', 'Peninjau', 'Status awal', 'Status baru', 'Catatan'],
            rows: history.map((item) => [`${date(item.time)}, ${time(item.time)}`, item.actor, item.before, item.after, item.note || '—']) }] : []),
        ],
        })} />
      </div>}
    </Card>

    <Card className={`${panel} grid @min-[625px]/case:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]`}>
      <section className={`${pad} grid min-w-0 content-start gap-3`}>
        <h3 className="flex items-center gap-2 font-semibold"><Camera className="size-4 text-muted-foreground" aria-hidden="true" /> Bukti foto</h3>
        <EvidenceView entry={entry} />
      </section>

      <section className={`${pad} grid min-w-0 content-start gap-4 border-t @min-[625px]/case:border-t-0 @min-[625px]/case:border-l`}>
        <h3 className="flex items-center gap-2 font-semibold"><ClipboardList className="size-4 text-muted-foreground" aria-hidden="true" /> Data kejadian</h3>
        <dl className="grid grid-cols-2 gap-3 rounded-md bg-muted/65 px-3 py-2.5">
          <div><dt className="text-xs text-muted-foreground">Kecepatan</dt><dd className={`text-lg font-semibold tabular-nums ${record?.flags.includes('speed') ? 'text-status-danger-foreground' : ''}`}>{record ? num(record.speed) : '—'}{record && <span className="ml-1 text-xs font-medium">km/j</span>}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Batas kecepatan</dt><dd className="text-lg font-semibold tabular-nums">{record ? num(record.limit) : '—'}{record && <span className="ml-1 text-xs font-medium">km/j</span>}</dd></div>
        </dl>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          {fields.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
        </dl>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t pt-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Bacaan awal {entry.source}</dt><dd className="font-semibold tabular-nums">{originalPlate}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Plat pada foto</dt><dd className="font-semibold tabular-nums">{plateOnPhoto(entry)}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-muted-foreground">Plat terverifikasi</dt><dd className="font-semibold tabular-nums">{verifiedPlate}</dd></div>
        </dl>
        {record && mayOpenLog && <PageLink module="log" id={record.id} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">Lihat rekaman di log <ExternalLink className="size-3.5" aria-hidden="true" /></PageLink>}
      </section>
    </Card>

    {mayEdit && <Card id="case-review-panel" className={`${panel} ${pad} gap-3`}>
      <h3 ref={reviewHeading} id="case-review" tabIndex={-1} className="scroll-mt-4 font-semibold">Tinjauan kasus</h3>
      <ReviewControls entry={entry} />
    </Card>}

    <Card className={panel}>
      <Collapsible key={`${entry.id}:${history.length > 0}`} defaultOpen={history.length > 0}>
        <CollapsibleTrigger asChild><Button variant="ghost" type="button" className="group h-11 w-full justify-between px-4 font-semibold">
          <span className="flex items-center gap-2"><History className="size-4 text-muted-foreground" aria-hidden="true" /> Riwayat tinjauan <span className="font-normal text-muted-foreground tabular-nums">{num(history.length)}</span></span>
          <ChevronRight className="size-4 text-muted-foreground group-data-[state=open]:rotate-90" aria-hidden="true" />
        </Button></CollapsibleTrigger>
        <CollapsibleContent>
          {history.length > 0 ? <ol className="divide-y divide-border border-t px-4">
            {history.map((item, index) => <li key={`${item.time}-${index}`} className="grid gap-1 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"><strong>{item.actor}</strong><time dateTime={item.time} className="text-xs text-muted-foreground tabular-nums">{date(item.time)}, {time(item.time)} WIB</time></div>
              <p>Status berubah dari <strong>{item.before}</strong> menjadi <strong>{item.after}</strong>.</p>
              {item.note && <p className={`${help} wrap-anywhere`}>{item.note}</p>}
            </li>)}
          </ol> : <p className="border-t px-4 py-3 text-sm text-muted-foreground">Belum ada perubahan pada kasus ini.</p>}
        </CollapsibleContent>
      </Collapsible>
    </Card>
  </section>
}
