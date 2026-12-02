import { Monitor } from 'lucide-react'
import { NativeSelectOption } from '@/components/ui/native-select'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { boardScene, num, type BoardMode, type PointConfig } from '@/domain/model'
import { clockPattern } from '../settings-validation'
import { SettingsField, SettingsSelect, fieldInput, heading, helpText } from '../settings-controls'

const modes = {
  safe: 'Aman',
  near: 'Mendekati batas',
  over: 'Melebihi batas · angka',
  message: 'Melebihi batas · pesan',
  extreme: 'Berlebihan',
  idle: 'Siaga',
  fault: 'Gangguan',
  test: 'Uji kecepatan',
} satisfies Record<BoardMode, string>

const displayColor = {
  safe: 'text-[#90c983]', near: 'text-[#f3c465]', over: 'text-[#ff796e]', message: 'text-[#ff796e]',
  extreme: 'text-[#ff796e]', idle: 'text-[#d9e6da]', fault: 'text-[#f3c465]',
} satisfies Record<Exclude<BoardMode, 'test'>, string>

export const languageLabels = { id: 'Indonesia', en: 'Inggris', both: 'Indonesia + English' } satisfies Record<PointConfig['language'], string>
export const idleLabels = { limit: 'Pengingat batas', logo: 'Logo pabrik', blank: 'Kosong' } satisfies Record<PointConfig['idleDisplay'], string>

export function scheduleText(config: Pick<PointConfig, 'scheduleMode' | 'scheduleStart' | 'scheduleEnd'>) {
  if (config.scheduleMode === 'always') return 'Selalu menyala'
  if (!clockPattern.test(config.scheduleStart) || !clockPattern.test(config.scheduleEnd) || config.scheduleStart === config.scheduleEnd) {
    return 'Isi dua jam yang berbeda'
  }
  return `${config.scheduleStart}–${config.scheduleEnd} WIB`
}

export function BoardPreview({ config, children, showMetadata = true, className = '' }: { config: PointConfig; children?: ReactNode; showMetadata?: boolean; className?: string }) {
  const [mode, setMode] = useState<BoardMode>('safe')
  const [speed, setSpeed] = useState(() => String(Math.max(config.minDisplaySpeed, config.limit - 2)))
  const [showMessage, setShowMessage] = useState(false)
  const scene = boardScene(config, mode, speed)
  const canSwitchPhase = mode === 'test' && scene.mode === 'over'
  const display = canSwitchPhase && showMessage ? boardScene(config, 'message') : scene
  const messageSize = typeof display.value === 'string' && display.value.length > 8 ? 'text-[24px]' : 'text-[32px]'
  const brightness = config.brightnessMode === 'auto' ? `Sensor cahaya · contoh ${config.brightness}%` : `Jadwal · ${config.brightness}%`

  return (
    <Card role="region" aria-labelledby="board-preview-title" className={`grid min-w-0 gap-3.5 rounded-lg border-border bg-muted p-4 shadow-none sm:p-5 ${className}`}>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-card text-primary"><Monitor className="size-4" aria-hidden="true" /></span>
        <h2 id="board-preview-title" className={heading}>Pratinjau papan</h2>
      </div>
      {children}
      <SettingsField id="board-preview-mode" label="Keadaan papan">
        <SettingsSelect id="board-preview-mode" value={mode} onChange={event => {
          setMode(event.target.value as BoardMode)
          setShowMessage(false)
        }}>
          {Object.entries(modes).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </SettingsSelect>
      </SettingsField>
      {mode === 'test' && (
        <SettingsField id="board-preview-speed" label="Kecepatan uji (km/j)">
          <Input id="board-preview-speed" type="number" min={0} step="0.1" className={fieldInput} value={speed} onChange={event => {
            setSpeed(event.target.value)
            setShowMessage(false)
          }} />
        </SettingsField>
      )}
      <div className="mx-auto grid aspect-[4/3] w-full max-w-[250px] place-items-center overflow-hidden rounded-lg border-[6px] border-[#303a33] bg-[#1a211d] p-3 text-center [background-image:radial-gradient(#303b34_1px,transparent_1px)] [background-size:6px_6px]" data-mode={display.mode} aria-live="polite">
        <div className={`grid max-w-full min-w-0 justify-items-center gap-1 break-words font-semibold ${displayColor[display.mode]}`} style={{ opacity: 0.52 + Math.min(100, Math.max(0, config.brightness)) * 0.0048 }}>
          <strong className={`max-w-full leading-tight whitespace-pre-line [overflow-wrap:anywhere] ${messageSize}`}>{typeof display.value === 'number' ? num(display.value) : display.value || <span className="sr-only">Papan kosong</span>}</strong>
          {display.unit && <span className="text-sm tabular-nums">{display.unit}</span>}
          {display.face && <span aria-hidden="true" className="text-[24px] leading-none">{display.face}</span>}
        </div>
      </div>
      <p className={`${helpText} text-center`} aria-live="polite">{display.note}</p>
      {canSwitchPhase && (
        <Button className="justify-self-start" size="sm" variant="outline" type="button" onClick={() => setShowMessage(value => !value)}>
          {showMessage ? 'Lihat fase angka' : 'Lihat fase pesan'}
        </Button>
      )}
      {showMetadata && (
        <dl className="grid gap-2 border-t border-border pt-3 text-[12px]">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt className="text-muted-foreground">Kecerahan</dt><dd className="font-medium">{brightness}</dd></div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1"><dt className="text-muted-foreground">Jadwal papan</dt><dd className="font-medium tabular-nums">{scheduleText(config)}</dd></div>
        </dl>
      )}
    </Card>
  )
}
