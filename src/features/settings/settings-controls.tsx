import { useState, type ComponentProps, type ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { PageLink } from '@/app/workspace/link'

export const formGrid = 'grid min-w-0 gap-3.5 sm:grid-cols-2'
export const splitLayout = 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:gap-[26px]'
export const heading = 'text-[19px] leading-snug font-semibold tracking-tight text-foreground'
export const helpText = 'text-[12px] leading-relaxed text-muted-foreground'
export const formActions = 'flex flex-wrap items-center gap-2 border-t border-border pt-4'
export const fieldInput = 'h-10 min-w-0 w-full border-input-outline bg-background text-base shadow-none disabled:border-input disabled:bg-muted/65 disabled:text-foreground disabled:opacity-100 sm:h-9 sm:text-sm'

export function SettingsField({ id, label, errors, children }: {
  id: string
  label: string
  errors?: readonly unknown[]
  children: ReactNode
}) {
  const issue = errors?.find(Boolean)
  const message = typeof issue === 'string' ? issue
    : issue && typeof issue === 'object' && 'message' in issue ? String(issue.message) : ''

  return (
    <Field data-invalid={!!message} className="grid min-w-0 content-start gap-1.5">
      <FieldLabel htmlFor={id} className="text-xs font-semibold">{label}</FieldLabel>
      {children}
      <FieldError id={`${id}-error`} className="text-xs">{message}</FieldError>
    </Field>
  )
}

export function fieldErrors(id: string, errors: readonly unknown[]) {
  const invalid = errors.some(Boolean)
  return { 'aria-invalid': invalid, 'aria-describedby': invalid ? `${id}-error` : undefined }
}

export function SettingsSelect({ className, ...props }: ComponentProps<typeof NativeSelect>) {
  return (
    <NativeSelect wrapperClassName="w-full min-w-0 has-[select:disabled]:opacity-100" className={cn(fieldInput, 'px-2.5 pr-8 py-1 text-foreground', className)} {...props} />
  )
}

export function SettingsCheck({ id, checked, onChange, children }: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}) {
  return (
    <Label htmlFor={id} className="min-h-9 cursor-pointer gap-2 py-1.5 text-sm font-normal leading-tight">
      <Checkbox id={id} checked={checked} onCheckedChange={value => onChange(value === true)} />
      {children}
    </Label>
  )
}

export function SettingsMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <Alert role={error ? 'alert' : 'status'} variant={error ? 'destructive' : 'default'} className={cn('px-3 py-2', error ? 'border-destructive/35 bg-destructive/5' : 'bg-muted')}>
      <AlertDescription className={cn(!error && 'text-foreground')}>{children}</AlertDescription>
    </Alert>
  )
}

export function SettingsReadOnly({ children }: { children: ReactNode }) {
  return <Alert className="bg-muted/55 py-2.5">
    <LockKeyhole aria-hidden="true" />
    <AlertDescription><strong className="text-foreground">Hanya lihat.</strong> {children}</AlertDescription>
  </Alert>
}

export function SettingsLink({ children, ...props }: ComponentProps<typeof PageLink>) {
  return <Button variant="outline" className="h-10 border-input-outline shadow-none sm:h-9" asChild><PageLink {...props}>{children}</PageLink></Button>
}

export function ConfirmSettings({ title, description, children, action, pending, error, destructive, onCancel, onConfirm }: {
  title: string
  description: string
  children?: ReactNode
  action: string
  pending: boolean
  error?: string
  destructive?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const [opener] = useState(() => document.activeElement)

  return (
    <AlertDialog open onOpenChange={open => { if (!open && !pending) onCancel() }}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden bg-card p-0"
        onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
        }}>
        <ScrollArea className="min-h-0" viewportProps={{ className: 'overscroll-contain' }}>
          <div className="grid gap-4 p-5 sm:p-6">
            <AlertDialogHeader className="place-items-start text-left">
              <AlertDialogTitle className={heading}>{title}</AlertDialogTitle>
              <AlertDialogDescription>{description}</AlertDialogDescription>
            </AlertDialogHeader>
            {children}
            {error && <SettingsMessage error>{error}</SettingsMessage>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
              <AlertDialogAction variant={destructive ? 'destructive' : 'default'} disabled={pending} onClick={event => {
                event.preventDefault()
                onConfirm()
              }}>
                {pending ? 'Menyimpan…' : action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </div>
        </ScrollArea>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Perubahan gagal disimpan. Coba lagi.'
}
