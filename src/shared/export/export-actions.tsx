import { Download, FileText } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { downloadExport, type ExportDocument, type ExportFormat } from './document'
import { cn } from '@/lib/utils'

type ExportActionsProps = {
  getDocument: () => ExportDocument
  rowCount: number
  className?: string
  children?: ReactNode
}

export function ExportActions({ getDocument, rowCount, className, children }: ExportActionsProps) {
  const [pending, setPending] = useState<ExportFormat | null>(null)
  const disabled = rowCount === 0 || pending !== null

  async function download(format: ExportFormat) {
    if (disabled) return
    const label = format === 'pdf' ? 'PDF' : 'Excel'
    setPending(format)
    try {
      await downloadExport(getDocument(), format)
      toast.success(`Unduhan ${label} dimulai.`)
    } catch {
      toast.error(`File ${label} gagal dibuat.`, { description: 'Coba unduh kembali.' })
    } finally {
      setPending(null)
    }
  }

  return (
    <div className={cn('print-hide flex flex-wrap items-center gap-2', className)} role="group" aria-label="Unduh data" aria-busy={pending !== null}>
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => void download('xlsx')}>
        <Download aria-hidden="true" />{pending === 'xlsx' ? 'Menyiapkan Excel…' : 'Unduh Excel'}
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => void download('pdf')}>
        <FileText aria-hidden="true" />{pending === 'pdf' ? 'Menyiapkan PDF…' : 'Unduh PDF'}
      </Button>
      {children}
    </div>
  )
}
