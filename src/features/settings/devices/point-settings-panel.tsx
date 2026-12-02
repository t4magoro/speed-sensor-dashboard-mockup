import { useState, type ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { NativeSelectOption } from '@/components/ui/native-select'
import { time, type Point } from '@/domain/model'
import { SettingsField, SettingsMessage, SettingsSelect, helpText } from '../settings-controls'

export function PointSettingsPanel({ points, point, showPending, onSelect, children }: {
  points: readonly Point[]
  point: Point
  showPending: boolean
  onSelect: (id: string) => void
  children: ReactNode
}) {
  const [selection, setSelection] = useState(point.id)
  const pending = showPending && point.pending

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="grid min-w-0 gap-3.5 rounded-lg p-3.5 shadow-none sm:p-4 xl:grid-cols-[minmax(0,360px)_1fr] xl:items-center xl:gap-5">
        <form className="flex min-w-0 items-end gap-2" onSubmit={event => {
          event.preventDefault()
          onSelect(selection)
        }}>
          <div className="min-w-0 flex-1">
            <SettingsField id="settings-point" label="Titik pantau">
              <SettingsSelect id="settings-point" value={selection} onChange={event => setSelection(event.target.value)}>
                {points.map(option => <NativeSelectOption key={option.id} value={option.id}>{option.id} · {option.name}</NativeSelectOption>)}
              </SettingsSelect>
            </SettingsField>
          </div>
          <Button variant="outline" type="submit" className="h-10 border-input-outline shadow-none sm:h-9">Buka titik</Button>
        </form>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 border-t border-border pt-3 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground"><MapPin className="size-4" aria-hidden="true" /></span>
            <div className="grid min-w-0 gap-0.5">
              <strong className="text-sm wrap-anywhere">{point.id} · {point.name}</strong>
              <span className={helpText}>{point.lastSeen && <>Sinyal terakhir {time(point.lastSeen)} WIB · </>}{point.pack}</span>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            <Badge variant="secondary" className={point.online ? '' : 'bg-status-warning text-status-warning-foreground'}>
              <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{point.online ? 'Online' : 'Offline'}
            </Badge>
            {point.radar !== 'Normal' && <Badge variant="outline">Radar {point.radar.toLowerCase()}</Badge>}
            <Badge variant={pending ? 'secondary' : 'outline'} className={pending ? 'bg-status-warning text-status-warning-foreground' : ''}>
              {pending ? 'Menunggu sinkronisasi' : 'Konfigurasi aktif'}
            </Badge>
          </div>
        </div>
      </Card>
      {pending && <SettingsMessage>Pengaturan tersimpan akan diterapkan saat titik kembali online.</SettingsMessage>}
      {children}
    </div>
  )
}
