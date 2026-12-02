import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { PageLink, useWorkspaceHome } from './workspace/link'

export class AccessDenied extends Error {
  constructor() { super('Akses ditolak') }
}

export function PageState({ title, description, onRetry }: { title: string; description?: string; onRetry?: () => void }) {
  const home = useWorkspaceHome()
  return <Empty className="mx-auto mt-5 max-w-xl border bg-card">
    <EmptyHeader>
      <EmptyMedia variant="icon"><AlertCircle className="size-5 text-primary" aria-hidden="true" /></EmptyMedia>
      <EmptyTitle><h2>{title}</h2></EmptyTitle>
      {(description || !home) && <EmptyDescription>{home || onRetry ? description : 'Akun ini belum memiliki akses ke halaman mana pun. Hubungi Admin untuk meminta izin.'}</EmptyDescription>}
    </EmptyHeader>
    {onRetry ? <EmptyContent><Button onClick={onRetry}>Coba lagi</Button></EmptyContent> : home && <EmptyContent>
      <Button variant="outline" asChild><PageLink module={home}>{home === 'ringkasan' ? 'Kembali ke ringkasan' : 'Buka halaman yang tersedia'}</PageLink></Button>
    </EmptyContent>}
  </Empty>
}
