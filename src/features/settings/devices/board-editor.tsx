import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { canAccess, type AccessPolicy } from '@/domain/access'
import { num, type Point, type PointConfig, type Role } from '@/domain/model'
import { useWorkspaceMutation } from '@/app/workspace/query'
import { BoardPreview, idleLabels, languageLabels, scheduleText } from './board-preview'
import {
  ConfirmSettings, SettingsCheck, SettingsField, SettingsLink, SettingsMessage, SettingsReadOnly, SettingsSelect,
  errorMessage, fieldErrors, fieldInput, formActions, formGrid, heading, helpText, splitLayout,
} from '../settings-controls'
import { boardFormSchema, clockPattern } from '../settings-validation'

type BoardDraft = z.input<ReturnType<typeof boardFormSchema>>
type BoardValues = Omit<BoardDraft, 'brightness' | 'minDisplaySpeed'> & { brightness: number; minDisplaySpeed: number }

const brightnessLabels = { auto: 'Otomatis (sensor cahaya)', schedule: 'Jadwal' } as const
const scheduleLabels = { always: 'Selalu menyala', time: 'Terjadwal' } as const

function toDraft(config: PointConfig): BoardDraft {
  const { warning, idle, idleDisplay, language, minDisplaySpeed, showFaces, brightness, brightnessMode, scheduleMode, scheduleStart, scheduleEnd } = config
  return { warning, idle, idleDisplay, language, minDisplaySpeed: String(Math.min(config.limit, minDisplaySpeed)), showFaces, brightness: String(brightness), brightnessMode, scheduleMode, scheduleStart, scheduleEnd }
}

function boardValues(value: BoardDraft, config: PointConfig): BoardValues {
  return {
    ...value,
    brightness: value.brightness === '' ? config.brightness : Number(value.brightness),
    minDisplaySpeed: value.minDisplaySpeed === '' ? config.minDisplaySpeed : Number(value.minDisplaySpeed),
  }
}

export function BoardEditor({ point, role, permissions, editing }: { point: Point; role: Role; permissions: AccessPolicy; editing: boolean }) {
  const config = editing ? point.pending ?? point.config : point.config
  const [review, setReview] = useState<BoardValues | null>(null)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const mutation = useWorkspaceMutation()
  const schema = boardFormSchema(config.limit)
  const form = useForm({
    defaultValues: toDraft(config),
    validators: { onChange: schema, onSubmit: schema },
    onSubmit: ({ value }) => {
      if (!editing) return
      const values = boardValues(schema.parse(value), config)
      setNotice('')
      setFailure('')
      setReview({
        ...values,
        scheduleStart: clockPattern.test(values.scheduleStart) ? values.scheduleStart : config.scheduleStart,
        scheduleEnd: clockPattern.test(values.scheduleEnd) ? values.scheduleEnd : config.scheduleEnd,
      })
    },
  })

  const renderMessage = (name: 'warning' | 'idle', label: string) => (
    <form.Field name={name} children={field => {
      const id = `board-${name}`
      const errors = field.state.meta.errors
      return (
        <SettingsField id={id} label={label} errors={errors}>
          <Textarea id={id} name={name} rows={2} {...fieldErrors(id, errors)}
            className="min-h-16 max-h-36 resize-y border-input-outline bg-background shadow-none disabled:border-input disabled:bg-muted/65 disabled:opacity-100"
            value={field.state.value} onBlur={field.handleBlur} onChange={event => field.handleChange(event.target.value)} />
        </SettingsField>
      )
    }} />
  )

  const renderInput = (name: 'minDisplaySpeed' | 'brightness' | 'scheduleStart' | 'scheduleEnd', label: string, options: { type?: string; min?: number; max?: number; step?: string } = {}) => (
    <form.Field name={name} children={field => {
      const id = `board-${name}`
      const errors = field.state.meta.errors
      return (
        <SettingsField id={id} label={label} errors={errors}>
          <Input id={id} name={name} {...options} {...fieldErrors(id, errors)} className={fieldInput} value={field.state.value} onBlur={field.handleBlur} onChange={event => field.handleChange(event.target.value)} />
        </SettingsField>
      )
    }} />
  )

  const renderSelect = (name: 'idleDisplay' | 'language' | 'brightnessMode' | 'scheduleMode', label: string, options: Record<string, string>) => (
    <form.Field name={name} children={field => (
      <SettingsField id={`board-${name}`} label={label}>
        <SettingsSelect id={`board-${name}`} name={name} value={field.state.value} onChange={event => field.handleChange(event.target.value as BoardDraft[typeof name])}>
          {Object.entries(options).map(([value, text]) => <NativeSelectOption key={value} value={value}>{text}</NativeSelectOption>)}
        </SettingsSelect>
      </SettingsField>
    )} />
  )

  async function saveBoard() {
    if (!editing || !review || mutation.isPending) return
    setFailure('')
    try {
      await mutation.mutateAsync({ type: 'board', point: point.id, values: review })
      form.reset(toDraft({ ...config, ...review }))
      setNotice(point.online ? 'Pengaturan papan LED diterapkan.' : 'Pengaturan papan disimpan dan menunggu sinkronisasi.')
      setReview(null)
    } catch (error) {
      setFailure(errorMessage(error))
    }
  }

  const preview = <form.Subscribe selector={state => state.values} children={value => (
    <BoardPreview config={editing ? { ...config, ...boardValues(value, config) } : config} className={editing ? '' : 'lg:col-start-2 lg:row-start-1'} />
  )} />

  return (
    <div className={splitLayout}>
      {!editing && preview}
      <Card className="gap-0 rounded-lg border-border p-4 shadow-none sm:p-5 lg:col-start-1 lg:row-start-1 lg:p-[22px]">
        <form noValidate className="grid min-w-0 gap-5" onSubmit={event => {
          event.preventDefault()
          void form.handleSubmit()
        }}>
          {!editing && <SettingsReadOnly>Pengaturan aktif tersedia untuk dipratinjau.</SettingsReadOnly>}
          <fieldset className="grid min-w-0 gap-2.5" disabled={!editing || mutation.isPending}>
            <legend className={`${heading} mb-3`}>Pesan dan tampilan</legend>
            <div className={formGrid}>
              {renderMessage('warning', 'Pesan pelanggaran')}
              {renderMessage('idle', 'Pesan saat siaga')}
              {renderSelect('idleDisplay', 'Tampilan saat siaga', idleLabels)}
              {renderSelect('language', 'Bahasa papan', languageLabels)}
              {renderInput('minDisplaySpeed', 'Abaikan di bawah (km/j)', { type: 'number', min: 0, max: config.limit, step: 'any' })}
              <div className="self-end">
                <form.Field name="showFaces" children={field => (
                  <SettingsCheck id="board-faces" checked={field.state.value} onChange={field.handleChange}>Tampilkan wajah senyum / sedih</SettingsCheck>
                )} />
              </div>
            </div>
            <p className={helpText}>Batas {num(config.limit)} km/j · toleransi {num(config.tolerance)} km/j. Peringatan tanpa angka mulai {num(config.limit * 2)} km/j (2 × batas).</p>
          </fieldset>

          <fieldset className="grid min-w-0 gap-3" disabled={!editing || mutation.isPending}>
            <legend className={`${heading} mb-3 w-full border-t border-border pt-4`}>Kecerahan dan jadwal</legend>
            <div className={formGrid}>
              {renderSelect('brightnessMode', 'Mode kecerahan', brightnessLabels)}
              {renderInput('brightness', 'Kecerahan (%)', { type: 'number', min: 0, max: 100 })}
              {renderSelect('scheduleMode', 'Jadwal papan', scheduleLabels)}
              <form.Subscribe selector={state => state.values.scheduleMode} children={mode => mode === 'time' && (
                <div className="grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:gap-3">
                  {renderInput('scheduleStart', 'Mulai (WIB)', { type: 'time' })}
                  {renderInput('scheduleEnd', 'Selesai (WIB)', { type: 'time' })}
                </div>
              )} />
            </div>
          </fieldset>

          {notice && <SettingsMessage>{notice}</SettingsMessage>}
          {(editing || canAccess(role, 'pengaturan', permissions) || canAccess(role, 'audit', permissions)) && <div className={formActions}>
            {editing && <Button type="submit" className="h-10 sm:h-9" disabled={mutation.isPending}>Simpan dan kirim ke papan</Button>}
            {canAccess(role, 'pengaturan', permissions) && <SettingsLink module="pengaturan" search={{ point: point.id }}>Aturan titik</SettingsLink>}
            {canAccess(role, 'audit', permissions) && <SettingsLink module="audit" search={{ target: point.id }}>Riwayat perubahan</SettingsLink>}
          </div>}
        </form>
      </Card>

      {editing && preview}

      {review && (
        <ConfirmSettings title="Tinjau pengaturan papan" description={point.online ? 'Perubahan akan diterapkan ke papan demo ini.' : 'Titik sedang offline. Pengaturan akan diterapkan saat titik kembali online.'}
          action={point.online ? 'Kirim ke papan' : 'Simpan pengaturan'} pending={mutation.isPending} error={failure} onCancel={() => setReview(null)} onConfirm={() => void saveBoard()}>
          <dl className="grid gap-x-4 gap-y-2 rounded-md bg-muted p-3 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Titik pantau</dt><dd className="font-medium">{point.id} · {point.name}</dd>
            <dt className="text-muted-foreground">Pesan pelanggaran</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{review.warning}</dd>
            <dt className="text-muted-foreground">Pesan saat siaga</dt><dd className="whitespace-pre-line [overflow-wrap:anywhere]">{review.idle}</dd>
            <dt className="text-muted-foreground">Tampilan siaga</dt><dd>{idleLabels[review.idleDisplay]} · {languageLabels[review.language]}</dd>
            <dt className="text-muted-foreground">Abaikan di bawah</dt><dd>{num(review.minDisplaySpeed)} km/j · ikon wajah {review.showFaces ? 'aktif' : 'nonaktif'}</dd>
            <dt className="text-muted-foreground">Kecerahan</dt><dd>{brightnessLabels[review.brightnessMode]} · {num(review.brightness)}%</dd>
            <dt className="text-muted-foreground">Jadwal papan</dt><dd>{scheduleText(review)}</dd>
          </dl>
        </ConfirmSettings>
      )}
    </div>
  )
}
