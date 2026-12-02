import { ImageOff, Maximize2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { evidencePhoto, type EvidencePhoto } from '@/data/evidence'
import type { Violation } from '@/domain/model'

export const evidenceLabels: Record<Violation['evidence'], string> = {
  available: 'Foto tersedia',
  missing: 'Foto belum tersedia',
  unreadable: 'Plat pada foto tidak terbaca',
  expired: 'Bukti kedaluwarsa',
}

export function plateOnPhoto(entry: Violation) {
  if (entry.evidence === 'unreadable') return 'Tidak terbaca'
  if (entry.evidence !== 'available') return '—'
  return entry.photoPlate || entry.originalPlate || entry.verifiedPlate || '—'
}

function MissingPhoto({ title, description }: { title: string; description: string }) {
  return <Empty className="min-h-40 items-center justify-center border bg-muted/50 p-4 md:p-4">
    <EmptyHeader className="gap-1">
      <EmptyMedia className="mb-1"><ImageOff className="size-6 text-muted-foreground" aria-hidden="true" /></EmptyMedia>
      <EmptyTitle className="text-sm font-semibold">{title}</EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
    </EmptyHeader>
  </Empty>
}

function PhotoFrame({ photo, entry, zoomed = false }: { photo: EvidencePhoto; entry: Violation; zoomed?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <MissingPhoto title="Foto gagal dimuat" description="Metadata kejadian tetap tersedia." />

  const { x, y, width, height, clipPath, tilt } = photo.plate
  const plate = plateOnPhoto(entry)
  const text = entry.evidence === 'unreadable' ? 'PLAT KABUR' : plate
  // The width and height of the source plate determine the text size at each viewport.
  const fontSize = `${Math.min(height * 0.6 / photo.ratio, width * 1.38 / text.length)}cqw`
  return <div className="relative mx-auto w-full overflow-hidden rounded-md border border-border bg-muted @container"
    style={{ aspectRatio: photo.ratio, maxWidth: zoomed ? `calc(70dvh * ${photo.ratio})` : undefined }}>
    <img src={photo.src} alt={`Bukti foto kendaraan pada kasus ${entry.id}`} className="absolute inset-0 size-full" onError={() => setFailed(true)} />
    <span aria-hidden="true" className="absolute grid place-items-center overflow-hidden rounded-[1px] bg-zinc-950 text-center text-zinc-50"
      style={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`, clipPath }}>
      <span className="font-mono font-bold leading-none whitespace-nowrap" style={{ fontSize, transform: tilt ? `rotate(${tilt}deg)` : undefined }}>{text}</span>
    </span>
  </div>
}

export function EvidenceView({ entry }: { entry: Violation }) {
  if (entry.evidence === 'expired' || entry.evidence === 'missing') {
    return <MissingPhoto title={evidenceLabels[entry.evidence]} description={entry.evidence === 'expired' ? 'Masa simpan foto telah terlewati.' : 'Metadata kejadian tersedia untuk ditinjau.'} />
  }

  // A photo the pole's camera uploaded: shown as it is (the sample photos below are illustrations with a drawn plate).
  if (entry.photoUrl) {
    return <figure className="grid min-w-0 gap-2.5">
      <img src={entry.photoUrl} alt={`Bukti foto kendaraan pada kasus ${entry.id}`} className="w-full rounded-md border border-border bg-muted" />
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Foto kamera</span>
        {entry.evidence === 'unreadable' && <Badge variant="outline" className="border-status-warning-border bg-status-warning text-status-warning-foreground">{evidenceLabels.unreadable}</Badge>}
        <a href={entry.photoUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">Buka foto asli</a>
      </figcaption>
    </figure>
  }

  const photo = evidencePhoto(entry)
  return <Dialog>
    <figure className="grid min-w-0 gap-2.5">
      <PhotoFrame key={photo.src} photo={photo} entry={entry} />
      <figcaption className="flex flex-wrap items-start justify-between gap-x-2 gap-y-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          <span>Ilustrasi kasus</span>
          <span>
            <a href={photo.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">{photo.credit}</a>
            {' · '}<a href={photo.licenseUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">{photo.license}</a>
          </span>
          {entry.evidence === 'unreadable' && <Badge variant="outline" className="border-status-warning-border bg-status-warning text-status-warning-foreground">{evidenceLabels.unreadable}</Badge>}
        </div>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="shrink-0 max-sm:min-h-10"><Maximize2 aria-hidden="true" /> Perbesar foto</Button>
        </DialogTrigger>
      </figcaption>
    </figure>
    <DialogContent scrollable className="sm:max-w-5xl">
      <DialogHeader className="pr-8 text-left">
        <DialogTitle>Bukti foto {entry.id}</DialogTitle>
        <DialogDescription>Foto ilustrasi kasus · Plat pada foto {plateOnPhoto(entry)}</DialogDescription>
      </DialogHeader>
      <PhotoFrame photo={photo} entry={entry} zoomed />
    </DialogContent>
  </Dialog>
}
