import { ChevronDown } from 'lucide-react'
import { NativeSelectOption } from '@/components/ui/native-select'
import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { canAccess, isAdmin, type AccessPolicy } from '@/domain/access'
import { num, type Point, type PointConfig, type Role } from '@/domain/model'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { BoardPreview } from './board-preview'
import {
  ConfirmSettings, SettingsCheck, SettingsField, SettingsLink, SettingsMessage, SettingsReadOnly, SettingsSelect,
  errorMessage, fieldErrors, fieldInput, formActions, formGrid, heading, helpText, splitLayout,
} from '../settings-controls'
import { directions, ruleFormSchema } from '../settings-validation'

type RulesDraft = z.input<typeof ruleFormSchema>
type RuleField = 'limit' | 'tolerance' | `lanes[${number}].limit` | `lanes[${number}].tolerance`
const sectionTrigger = 'h-11 w-full justify-between px-3 text-left text-sm font-semibold hover:bg-muted/60'

function toDraft(config: PointConfig, lanes: number): RulesDraft {
  return {
    limit: String(config.limit), tolerance: String(config.tolerance),
    allowed: config.allowed, captureSpeed: config.captureSpeed, captureWrong: config.captureWrong,
    lanes: Array.from({ length: lanes }, (_, index) => {
      const lane = config.lanes[index + 1]
      return { limit: String(lane?.limit ?? ''), tolerance: String(lane?.tolerance ?? '') }
    }),
  }
}

function photoTriggers(config: Pick<PointConfig, 'captureSpeed' | 'captureWrong'>) {
  return [config.captureSpeed && 'Melebihi batas', config.captureWrong && 'Melawan arah'].filter(Boolean).join(' · ') || 'Nonaktif'
}

export function RulesEditor({ point, role, permissions, editing }: { point: Point; role: Role; permissions: AccessPolicy; editing: boolean }) {
  const admin = editing && isAdmin(role)
  const config = editing ? point.pending ?? point.config : point.config
  const lanes = point.pack === 'Lanjutan' ? point.lanes : 0
  const [previewLane, setPreviewLane] = useState(0)
  const [lanesOpen, setLanesOpen] = useState(false)
  const [review, setReview] = useState<RulesDraft | null>(null)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const mutation = useWorkspaceMutation()
  const form = useForm({
    defaultValues: toDraft(config, lanes),
    validators: { onChange: ruleFormSchema, onSubmit: ruleFormSchema },
    onSubmit: ({ value }) => {
      if (!editing) return
      setFailure('')
      setNotice('')
      setReview(ruleFormSchema.parse(value))
    },
  })

  const renderNumber = (name: RuleField, label: string) => (
    <form.Field name={name} children={field => {
      const id = `rules-${name.replace(/[.[\]]/g, '-')}`
      const errors = field.state.meta.errors
      return (
        <SettingsField id={id} label={label} errors={errors}>
          <Input id={id} name={name} disabled={!editing || mutation.isPending} type="number" min={0} step="any" placeholder={name.startsWith('lanes') ? 'Ikuti titik' : undefined} {...fieldErrors(id, errors)} className={fieldInput} value={field.state.value} onBlur={field.handleBlur} onChange={event => field.handleChange(event.target.value)} />
        </SettingsField>
      )
    }} />
  )

  async function saveRules() {
    if (!editing || !review || mutation.isPending) return
    setFailure('')
    const updatedLanes: PointConfig['lanes'] = {}
    review.lanes.forEach((lane, index) => {
      if (!lane.limit && !lane.tolerance) return
      updatedLanes[index + 1] = {
        ...(lane.limit !== '' ? { limit: Number(lane.limit) } : {}),
        ...(lane.tolerance !== '' ? { tolerance: Number(lane.tolerance) } : {}),
      }
    })
    const values = {
      limit: Number(review.limit), tolerance: Number(review.tolerance), lanes: updatedLanes,
      ...(admin ? { allowed: review.allowed, captureSpeed: review.captureSpeed, captureWrong: review.captureWrong } : {}),
    }
    try {
      await mutation.mutateAsync({ type: 'rules', point: point.id, values })
      form.reset(toDraft({ ...config, ...values }, lanes))
      setNotice(point.online ? 'Aturan titik diperbarui.' : 'Aturan titik disimpan dan menunggu sinkronisasi.')
      setReview(null)
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  return (
    <div className={splitLayout}>
      <Card className="gap-0 rounded-lg border-border p-4 shadow-none sm:p-5 lg:p-[22px]">
        <form noValidate className="grid min-w-0 gap-5" onSubmit={event => {
          event.preventDefault()
          void form.handleSubmit()
        }}>
          {!editing && <SettingsReadOnly>Pratinjau memakai aturan aktif di titik ini.</SettingsReadOnly>}
          <section className="grid gap-3">
            <h2 className={heading}>Batas dan toleransi</h2>
            <div className={formGrid}>
              {renderNumber('limit', 'Batas kecepatan (km/j)')}
              {renderNumber('tolerance', 'Toleransi (km/j)')}
            </div>
            <p className={helpText}>Kecepatan yang melebihi batas ditambah toleransi memicu kasus pelanggaran. Papan menampilkan pesan tanpa angka mulai dua kali batas.</p>
          </section>

          {lanes > 0 && (
            <form.Subscribe selector={state => Object.entries(state.fieldMeta).some(([name, meta]) => name.startsWith('lanes[') && Boolean(meta?.errors.length))} children={hasError => (
              <Collapsible className="group min-w-0 rounded-md border border-border" open={lanesOpen || hasError} onOpenChange={setLanesOpen}>
                <CollapsibleTrigger asChild><Button type="button" variant="ghost" className={sectionTrigger}>
                  <span>Batas per lajur <span className="ml-1.5 text-xs font-normal text-muted-foreground">{lanes} lajur</span></span>
                  <ChevronDown className="size-4 text-muted-foreground group-data-[state=open]:rotate-180" aria-hidden="true" />
                </Button></CollapsibleTrigger>
                <CollapsibleContent forceMount className="grid gap-4 border-t border-border p-3 data-[state=closed]:hidden">
                  <p className={helpText}>Kosongkan nilai agar lajur mengikuti aturan titik.</p>
                  {Array.from({ length: lanes }, (_, index) => (
                    <fieldset key={index} className={formGrid}>
                      <legend className="mb-2 text-sm font-semibold">Lajur {index + 1}</legend>
                      {renderNumber(`lanes[${index}].limit`, `Batas lajur ${index + 1} (km/j)`)}
                      {renderNumber(`lanes[${index}].tolerance`, `Toleransi lajur ${index + 1} (km/j)`)}
                    </fieldset>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            )} />
          )}

          <Collapsible className="group min-w-0 rounded-md border border-border">
            <CollapsibleTrigger asChild><Button type="button" variant="ghost" className={sectionTrigger}>
              Arah dan pemicu foto
              <ChevronDown className="size-4 text-muted-foreground group-data-[state=open]:rotate-180" aria-hidden="true" />
            </Button></CollapsibleTrigger>
            <CollapsibleContent forceMount className="grid gap-3 border-t border-border p-3 data-[state=closed]:hidden">
              {admin ? (
                <>
                  <form.Field name="allowed" children={field => (
                    <SettingsField id="rules-allowed" label="Arah yang diizinkan">
                      <SettingsSelect id="rules-allowed" value={field.state.value} onChange={event => field.handleChange(event.target.value as PointConfig['allowed'])}>
                        {directions.map(direction => <NativeSelectOption key={direction}>{direction}</NativeSelectOption>)}
                      </SettingsSelect>
                    </SettingsField>
                  )} />
                  <fieldset className="flex flex-wrap gap-x-5">
                    <legend className="mb-1 text-xs font-semibold">Ambil foto saat</legend>
                    <form.Field name="captureSpeed" children={field => (
                      <SettingsCheck id="rules-capture-speed" checked={field.state.value} onChange={field.handleChange}>Melebihi batas</SettingsCheck>
                    )} />
                    <form.Field name="captureWrong" children={field => (
                      <SettingsCheck id="rules-capture-wrong" checked={field.state.value} onChange={field.handleChange}>Melawan arah</SettingsCheck>
                    )} />
                  </fieldset>
                </>
              ) : (
                <dl className={`${formGrid} text-sm`}>
                  <div><dt className={helpText}>Arah yang diizinkan</dt><dd>{point.config.allowed}</dd></div>
                  <div><dt className={helpText}>Ambil foto saat</dt><dd>{photoTriggers(point.config)}</dd></div>
                </dl>
              )}
            </CollapsibleContent>
          </Collapsible>

          {notice && <SettingsMessage>{notice}</SettingsMessage>}
          {(editing || ['papan', 'titik', 'audit'].some(module => canAccess(role, module, permissions))) && <div className={formActions}>
            {editing && <Button type="submit" className="h-10 sm:h-9" disabled={mutation.isPending}>Simpan aturan</Button>}
            {canAccess(role, 'papan', permissions) && <SettingsLink module="papan" search={{ point: point.id }}>Pengaturan papan</SettingsLink>}
            {canAccess(role, 'titik', permissions) && <SettingsLink module="titik" id={point.id}>Detail titik</SettingsLink>}
            {canAccess(role, 'audit', permissions) && <SettingsLink module="audit" search={{ target: point.id }}>Riwayat perubahan</SettingsLink>}
          </div>}
        </form>
      </Card>

      <form.Subscribe selector={state => state.values} children={value => {
        const lane = value.lanes[previewLane - 1]
        const limit = Number(lane?.limit || value.limit)
        const tolerance = Number(lane?.tolerance || value.tolerance)
        const draft = Number.isFinite(limit) && limit > 0 && !!(lane?.tolerance || value.tolerance) && Number.isFinite(tolerance) && tolerance >= 0 && tolerance < limit
        const preview = draft ? { ...config, limit, tolerance, minDisplaySpeed: Math.min(config.minDisplaySpeed, limit) } : config
        return (
          <BoardPreview config={preview} showMetadata={false}>
            {lanes > 0 && <SettingsField id="rules-preview-lane" label="Aturan untuk pratinjau">
              <SettingsSelect id="rules-preview-lane" value={previewLane} onChange={event => setPreviewLane(Number(event.target.value))}>
                <NativeSelectOption value={0}>Aturan titik</NativeSelectOption>
                {value.lanes.map((_, index) => <NativeSelectOption key={index} value={index + 1}>Lajur {index + 1}</NativeSelectOption>)}
              </SettingsSelect>
            </SettingsField>}
            {!draft && <p className={helpText}>Aturan tersimpan digunakan sampai nilai batas dan toleransi valid.</p>}
          </BoardPreview>
        )
      }} />

      {review && (
        <ConfirmSettings title="Tinjau aturan titik" description={point.online ? `Konfirmasi aturan baru untuk ${point.name}.` : `${point.name} sedang offline. Aturan akan diterapkan saat titik kembali online.`}
          action="Terapkan aturan" pending={mutation.isPending} error={failure} onCancel={() => setReview(null)} onConfirm={() => void saveRules()}>
          <dl className="grid gap-x-4 gap-y-2 rounded-md bg-muted p-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Aturan titik</dt><dd className="font-medium">Batas {num(Number(review.limit))} km/j · toleransi {num(Number(review.tolerance))} km/j</dd>
            {review.lanes.map((lane, index) => (
              <div className="contents" key={index}>
                <dt className="text-muted-foreground">Lajur {index + 1}</dt>
                <dd>{!lane.limit && !lane.tolerance ? 'Ikuti aturan titik' : `Batas ${num(Number(lane.limit || review.limit))} km/j · toleransi ${num(Number(lane.tolerance || review.tolerance))} km/j`}</dd>
              </div>
            ))}
            {admin && <><dt className="text-muted-foreground">Arah / pemicu foto</dt><dd>{review.allowed} / {photoTriggers(review)}</dd></>}
          </dl>
        </ConfirmSettings>
      )}
    </div>
  )
}
