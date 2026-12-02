import { ChevronRight, MapPin, Radio, Wifi, WifiOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { canAccess, canManage } from "@/domain/access"
import { boardScene, date, effectiveRule, num, time, type BoardMode, type Detection, type Point } from "@/domain/model"
import { PageLink } from "@/app/workspace/link"
import { useWorkspaceMutation } from "@/app/workspace/query"
import type { WorkspacePageProps } from "@/app/workspace/types"
import { VehicleTable } from "./vehicle-log-table"
import { BackLink, EmptyRows, Facts, km, NetworkBadge, RadarBadge, StatusBadge, touchLink } from "./monitoring-components"
import { speedStates } from "./monitoring-data"

export function PointsPage({ data }: WorkspacePageProps) {
  const rows = data.points.map(point => ({ point, latest: data.records.find(record => record.point === point.id) }))
  const online = rows.filter(({ point }) => point.online).length
  const offline = rows.length - online
  return (
    <section aria-labelledby="point-list-title" className="ops-page">
      <Card className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 shadow-none sm:px-5">
        <div className="grid gap-1">
          <h2 id="point-list-title">Daftar titik</h2>
          <p className="text-sm text-muted-foreground">{num(rows.length)} titik pantau</p>
        </div>
        {rows.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone="good">{num(online)} online</StatusBadge>
          {offline > 0 && <StatusBadge tone="warn">{num(offline)} offline</StatusBadge>}
        </div>}
      </Card>
      {rows.length > 0 ? <ul aria-label="Status seluruh titik pantau" className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {rows.map(({ point, latest }) => <li key={point.id} className="min-w-0">
          <Card className="group relative h-full min-w-0 gap-0 p-0 shadow-none hover:border-primary/40 focus-within:border-primary">
            <div className="flex min-w-0 items-center gap-2.5 px-4 py-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                <MapPin className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold leading-tight">
                  <PageLink module="titik" id={point.id} className="after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring">{point.name}</PageLink>
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">{point.id} · {point.pack}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <div className="flex flex-wrap justify-end gap-1 max-[360px]:max-w-14"><NetworkBadge point={point} /><RadarBadge point={point} /></div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 border-t bg-muted/35 px-4 py-2.5">
              <div><dt className="text-xs text-muted-foreground">Deteksi terakhir</dt><dd className="mt-0.5 text-base font-semibold tabular-nums">{km(latest?.speed)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Batas umum</dt><dd className="mt-0.5 text-base font-semibold tabular-nums">{km(point.config.limit)}</dd></div>
            </dl>
            <div className="mt-auto grid gap-1 px-4 py-2.5 text-xs text-muted-foreground tabular-nums">
              <p>{latest ? <>Deteksi <time dateTime={latest.time}>{date(latest.time)} · {time(latest.time)} WIB</time></> : 'Belum ada deteksi'}</p>
              {!point.online && <p>Terakhir terhubung <time dateTime={point.lastSeen}>{date(point.lastSeen)} · {time(point.lastSeen)} WIB</time></p>}
            </div>
          </Card>
        </li>)}
      </ul> : <EmptyRows>Belum ada titik pantau.</EmptyRows>}
    </section>
  )
}

const boardStates = { ...speedStates, idle: "Siaga", fault: "Gangguan" } as const
type BoardState = keyof typeof boardStates

const boardColor = {
  safe: "text-[#9ad191]", near: "text-[#f4c465]", idle: "text-[#d9e6da]", fault: "text-[#f4c465]",
  over: "text-[#ff857a]", message: "text-[#ff857a]", extreme: "text-[#ff857a]",
} satisfies Record<Exclude<BoardMode, "test">, string>

function Board({ point, records, search, setSearch, settingsLink }: Pick<WorkspacePageProps, "search" | "setSearch"> & {
  point: Point; records: Detection[]; settingsLink: boolean
}) {
  const selected = Object.hasOwn(boardStates, search.board ?? "") ? search.board as BoardState : undefined
  const latestForBoard = records.find(record => !record.flags.includes("wrong"))
  const autoMode = point.radar === "Gangguan" ? "fault" : point.radar === "Siaga" || !latestForBoard ? "idle" : "test"
  const recorded = autoMode === "test" && latestForBoard && latestForBoard.speed >= point.config.minDisplaySpeed
  const config = !selected && recorded ? { ...point.config, limit: latestForBoard.limit, tolerance: latestForBoard.tolerance } : point.config
  const preview = boardScene(config, selected ?? autoMode, latestForBoard?.speed)
  const showingMessage = preview.mode === "over" && search.phase === "message"
  const scene = showingMessage ? boardScene(config, "message") : preview
  const state = preview.mode === "message" ? "over" : preview.mode

  return (
    <Card className="min-w-0 gap-4 py-4">
      <CardHeader className="px-4">
        <CardTitle><h2>Papan LED</h2></CardTitle>
        {settingsLink && <CardAction><PageLink module="papan" search={{ point: point.id }} className={touchLink}>Pengaturan papan</PageLink></CardAction>}
      </CardHeader>
      <CardContent className="grid min-w-0 gap-4 px-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
        <figure className="grid min-h-32 min-w-0 place-items-center rounded-lg border-[5px] border-[#303a33] bg-[#1a211d] p-3 text-center [background-image:radial-gradient(#303b34_1px,transparent_1px)] [background-size:6px_6px]" aria-label={`Pratinjau papan LED · ${boardStates[state]}`} aria-live="polite">
          <div className={`grid min-w-0 max-w-full justify-items-center gap-1 ${boardColor[scene.mode]}`}>
            <strong className={`max-w-full leading-tight font-semibold wrap-anywhere whitespace-pre-line tabular-nums ${typeof scene.value === "string" && scene.value.length > 8 ? "text-2xl" : "text-3xl"}`}>{typeof scene.value === "number" ? num(scene.value) : scene.value || <span className="sr-only">Papan kosong</span>}</strong>
            {scene.unit && <span className="text-sm font-semibold tabular-nums">{scene.unit}</span>}
            {scene.face && <span className="text-lg leading-none" aria-hidden="true">{scene.face}</span>}
          </div>
        </figure>
        <div className="grid min-w-0 gap-2.5">
          <div><p className="text-sm font-semibold">{boardStates[state]}</p><p className="mt-1 text-xs text-muted-foreground">{selected ? "Contoh keadaan" : "Keadaan dari data terakhir"} · {scene.note}</p></div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Keadaan papan">
            {(Object.entries(boardStates) as [BoardState, string][]).map(([mode, label]) => <Button key={mode} size="sm" type="button" variant={mode === state ? "secondary" : "outline"} aria-pressed={mode === state} onClick={() => setSearch({ ...search, board: mode, phase: undefined })}>{label}</Button>)}
          </div>
          {(state === "over" || selected) && <div className="flex flex-wrap gap-1.5">
            {state === "over" && <Button size="sm" type="button" variant="ghost" onClick={() => setSearch({ ...search, phase: showingMessage ? undefined : "message" })}>{showingMessage ? "Tampilkan angka" : "Tampilkan pesan"}</Button>}
            {selected && <Button size="sm" type="button" variant="ghost" onClick={() => setSearch({ ...search, board: undefined, phase: undefined })}>Lihat keadaan saat ini</Button>}
          </div>}
        </div>
      </CardContent>
    </Card>
  )
}

function DeviceStatus({ point, latest, mayConfigure, maySimulate }: { point: Point; latest?: Detection; mayConfigure: boolean; maySimulate: boolean }) {
  const scenario = useWorkspaceMutation()
  const scenarios = [[point.online ? "offline" : "online", point.online ? "Putuskan sambungan" : "Sambungkan kembali"], ["fault", "Gangguan radar"], ["idle", "Radar siaga"], ["normal", "Radar normal"]] as const
  const overrideLanes = Object.keys(point.config.lanes)
  return (
    <Card className="min-w-0 gap-4 py-4">
      <CardHeader className="px-4">
        <CardTitle><h2 className="flex items-center gap-2"><MapPin className="size-4 text-primary" aria-hidden="true" />{point.name}</h2></CardTitle>
        <CardDescription className="mt-1 text-xs">{point.id} · Paket {point.pack}</CardDescription>
        {mayConfigure && <CardAction><PageLink module="pengaturan" search={{ point: point.id }} className={touchLink}>Atur titik</PageLink></CardAction>}
      </CardHeader>
      <CardContent className="grid min-w-0 gap-4 px-4">
        {!point.online && <p className="flex flex-wrap items-center gap-2 rounded-lg border border-status-warning-border bg-status-warning px-3 py-2 text-xs text-status-warning-foreground"><WifiOff className="size-4" aria-hidden="true" />Offline. Dasbor menampilkan data terakhir dari {date(point.lastSeen)} · {time(point.lastSeen)} WIB.</p>}
        <Facts fields={[
          ["Sambungan", <NetworkBadge point={point} />], ["Radar", <RadarBadge point={point} />],
          ["Terakhir diperbarui", `${date(point.lastSeen)} · ${time(point.lastSeen)} WIB`],
          ["Deteksi terakhir", latest ? <><span>{km(latest.speed)}</span><small className="ml-2 font-normal text-muted-foreground">{date(latest.time)} · {time(latest.time)} WIB</small></> : "Belum ada deteksi"],
          ["Paket / lajur", `${point.pack} / ${point.lanes || "—"}`],
          ["Batas / toleransi aktif", `${num(point.config.limit)} / ${num(point.config.tolerance)} km/j`],
          ["Arah diizinkan", point.config.allowed],
          ...(overrideLanes.length ? [["Aturan aktif per lajur", overrideLanes.map(lane => {
            const rule = effectiveRule(point.config, Number(lane))
            return <span key={lane} className="block">Lajur {lane} · {num(rule.limit)} / {num(rule.tolerance)} km/j</span>
          })] as const] : []),
        ]} />
        {point.pending && <p className="rounded-lg bg-status-warning px-3 py-2 text-xs font-medium text-status-warning-foreground">Menunggu sinkronisasi · {num(point.pending.limit)} km/j + toleransi {num(point.pending.tolerance)} km/j</p>}
        {maySimulate && <section aria-labelledby="point-simulation" className="grid gap-2 border-t border-border pt-3">
          <h3 id="point-simulation" className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Radio className="size-4" aria-hidden="true" /> Simulasi perangkat</h3>
          <div className="flex flex-wrap gap-2">
            {scenarios.map(([value, label]) => <Button key={value} type="button" variant="outline" size="sm" disabled={scenario.isPending} onClick={() => scenario.mutate({ type: "scenario", point: point.id, value })}>{value === "online" && <Wifi className="size-4" aria-hidden="true" />}{label}</Button>)}
          </div>
          {scenario.isError && <p role="alert" className="text-xs text-destructive">{scenario.error.message}</p>}
        </section>}
      </CardContent>
    </Card>
  )
}

export function PointDetail({ id, data, user, search, setSearch }: WorkspacePageProps) {
  const point = data.points.find(item => item.id === id)
  if (!point) return null
  const records = data.records.filter(record => record.point === point.id)
  const mayOpenLog = canAccess(user.role, "log", data.permissions)
  return (
    <div className="ops-page">
      <BackLink module="titik">Semua titik</BackLink>
      <DeviceStatus point={point} latest={records[0]} mayConfigure={canAccess(user.role, "pengaturan", data.permissions)} maySimulate={canManage(user.role, "titik", data.permissions)} />
      <Board point={point} records={records} search={search} setSearch={setSearch} settingsLink={canAccess(user.role, "papan", data.permissions)} />
      {mayOpenLog && <Card className="min-w-0 gap-4 py-4">
        <CardHeader className="px-4"><CardTitle><h2>Log titik terbaru</h2></CardTitle><CardAction><PageLink module="log" search={{ point: point.id }} className={touchLink}>Semua rekaman</PageLink></CardAction></CardHeader>
        <CardContent className="px-4"><VehicleTable records={records.slice(0, 8)} points={data.points} search={{ point: point.id }} /></CardContent>
      </Card>}
    </div>
  )
}
