import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Eye, EyeOff, Gauge } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { ScrollArea } from '@/components/ui/scroll-area'
import { demoPassword } from '@/data/demo/credentials'
import { repository } from '@/data/repository'
import { canAccess, firstAccessibleModule, isModuleId, type AccessPolicy } from '@/domain/access'
import type { Role } from '@/domain/model'
import './login.css'

const credentials = z.object({ email: z.email({ error: 'Masukkan alamat email yang valid.' }), password: z.string().min(1, 'Isi kata sandi.') })
const hourlyExample = [5, 20, 20, 21, 20, 19, 21, 20, 15, 4]
const loginToastId = 'login-result'

function notifyLoginFailure() {
  toast.error('Gagal masuk', { id: loginToastId })
}

function safeReturn(value: string | undefined, role: Role, permissions: AccessPolicy) {
  const landing = `/${firstAccessibleModule(role, permissions) ?? 'ringkasan'}`
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return landing
  try {
    const url = new URL(value, window.location.origin)
    const [module, id, ...rest] = url.pathname.split('/').filter(Boolean)
    if (url.origin !== window.location.origin || !module || !isModuleId(module) || rest.length || !canAccess(role, module, permissions)) return landing
    if (id && !['log', 'titik', 'pelanggaran'].includes(module)) return landing
    return url.pathname + url.search + url.hash
  } catch { return landing }
}

export function LoginPage({ returnTo }: { returnTo?: string }) {
  const router = useRouter()
  const client = useQueryClient()
  const [visible, setVisible] = useState(false)
  const [preset, setPreset] = useState('')
  const mutation = useMutation({ mutationFn: (values: z.infer<typeof credentials>) => repository.login(values.email, values.password) })
  const form = useForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: credentials },
    onSubmitInvalid: notifyLoginFailure,
    onSubmit: async ({ value }) => {
      try {
        const user = await mutation.mutateAsync(value)
        client.clear()
        toast.success('Berhasil masuk', { id: loginToastId, duration: 2400 })
        router.history.replace(safeReturn(returnTo, user.role, repository.workspaceAccess().permissions))
      } catch {
        notifyLoginFailure()
      }
    },
  })

  return <ScrollArea className="h-dvh" viewportProps={{ tabIndex: 0, 'aria-label': 'Halaman masuk' }}><main className="login-layout">
    <section className="login-visual" aria-label="Contoh volume kendaraan per jam">
      <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Gauge className="size-5" /></span><div><strong className="block">Speed Monitoring</strong><small className="text-muted-foreground">PT Great Giant Pineapple</small></div></div>
      <div><p className="mb-1 text-muted-foreground">Kendaraan terdeteksi pada 2 Desember · Data demo</p><strong className="login-total font-semibold text-primary">{hourlyExample.reduce((sum, value) => sum + value)}</strong></div>
      <ol className="login-bars" aria-label="Jumlah kendaraan dari pukul 05.00 hingga 15.00 WIB">
        {hourlyExample.map((value, index) => <li key={index}><b>{value}</b><i className={index === 3 ? 'is-peak' : ''} style={{ height: `${100 * value / Math.max(...hourlyExample)}%` }} aria-hidden="true" /><span>{String(index + 5).padStart(2, '0')}</span></li>)}
      </ol>
    </section>
    <Card className="login-card">
      <CardHeader><CardTitle><h1 className="text-3xl font-semibold tracking-tight">Masuk</h1></CardTitle><CardDescription>Gunakan email akun atau pilih salah satu akun demo.</CardDescription></CardHeader>
      <CardContent className="grid gap-4">
        <div><p className="mb-2 text-sm font-medium">Akun demo</p><div className="grid grid-cols-3 gap-1.5" aria-label="Pilihan akun demo">
          {repository.accounts().map(account => <Button key={account.id} type="button" variant={preset === account.id ? 'secondary' : 'outline'} aria-pressed={preset === account.id} className="h-14 min-w-0 justify-start px-2.5 text-left" onClick={() => {
            form.setFieldValue('email', account.email)
            form.setFieldValue('password', demoPassword)
            setPreset(account.id)
            mutation.reset()
          }}><span className="min-w-0"><strong className="block truncate">{account.roleName}</strong><small className="block truncate font-normal text-muted-foreground">{account.name}</small></span></Button>)}
        </div></div>
        <form className="grid gap-3.5" noValidate onSubmit={event => { event.preventDefault(); void form.handleSubmit() }}>
          <form.Field name="email">{field => <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" autoComplete="username" placeholder="nama@perusahaan.co.id" className="h-11" value={field.state.value} aria-invalid={!field.state.meta.isValid} aria-describedby={field.state.meta.isValid ? undefined : 'login-email-error'} onBlur={field.handleBlur} onChange={event => { field.handleChange(event.target.value); mutation.reset(); setPreset('') }} />
            <FieldError id="login-email-error" className="text-xs" errors={field.state.meta.errors} />
          </Field>}</form.Field>
          <form.Field name="password">{field => <Field data-invalid={!field.state.meta.isValid} className="gap-1.5">
            <FieldLabel htmlFor="password">Kata sandi</FieldLabel>
            <InputGroup className="h-11">
              <InputGroupInput id="password" type={visible ? 'text' : 'password'} autoComplete="current-password" className="h-full" value={field.state.value} aria-invalid={!field.state.meta.isValid} aria-describedby={field.state.meta.isValid ? undefined : 'login-password-error'} onBlur={field.handleBlur} onChange={event => { field.handleChange(event.target.value); mutation.reset(); setPreset('') }} />
              <InputGroupAddon align="inline-end"><InputGroupButton size="icon-sm" aria-label={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</InputGroupButton></InputGroupAddon>
            </InputGroup>
            <FieldError id="login-password-error" className="text-xs" errors={field.state.meta.errors} />
          </Field>}</form.Field>
          {mutation.error && <Alert variant="destructive" className="border-destructive/35 bg-destructive/5 px-3 py-2"><AlertDescription>{mutation.error.message}</AlertDescription></Alert>}
          <form.Subscribe selector={state => state.isSubmitting}>{isSubmitting => <Button className="h-11" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Memeriksa akun…' : 'Masuk'}</Button>}</form.Subscribe>
        </form>
      </CardContent>
    </Card>
  </main></ScrollArea>
}
