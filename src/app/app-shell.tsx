import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { Activity, Archive, ChartNoAxesCombined, CircleAlert, ClipboardList, FileText, Gauge, History, LayoutGrid, LogOut, Monitor, Moon, Radar, RefreshCw, ScanSearch, Settings2, Sun, Users, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { canAccess, type AccessPolicy } from '@/domain/access'
import type { User } from '@/domain/model'
import { useTheme } from './theme-provider'
import { PageLink, useWorkspaceHome } from './workspace/link'
import { moduleTitle, navigationGroups } from './workspace/navigation'
import { useWorkspaceLogout, workspaceSnapshot } from './workspace/query'

const icons: Record<string, LucideIcon> = {
  ringkasan: LayoutGrid, titik: Radar, log: ClipboardList, statistik: ChartNoAxesCombined,
  pelanggaran: CircleAlert, 'cari-plat': ScanSearch, berulang: Activity, laporan: FileText,
  papan: Monitor, pengaturan: Settings2, pengguna: Users, retensi: Archive, audit: History,
}

const refreshClock = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
const sidebarIcon = 'size-[44px] text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:size-7'

function AppSidebar({ user, roleName, module, permissions }: { user: User; roleName: string; module: string; permissions: AccessPolicy }) {
  const { isMobile, setOpenMobile } = useSidebar()
  const { theme, toggleTheme } = useTheme()
  const logout = useWorkspaceLogout()
  const home = useWorkspaceHome()
  const navigating = useRef(false)
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')
  const themeAction = theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'
  const ThemeIcon = theme === 'dark' ? Sun : Moon

  function followLink() {
    if (isMobile) {
      navigating.current = true
      setOpenMobile(false)
    }
  }

  function restoreFocus(event: Event) {
    event.preventDefault()
    const target = navigating.current ? '#work-title' : '[data-slot=sidebar-trigger]'
    navigating.current = false
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
  }

  return <Sidebar variant="inset" collapsible="icon" onMobileCloseAutoFocus={restoreFocus}>
    <SidebarHeader className="flex-row items-center">
      <SidebarMenu className="min-w-0 flex-1"><SidebarMenuItem>
        {home ? <SidebarMenuButton asChild size="lg" tooltip="Speed Monitoring">
          <PageLink module={home} onClick={followLink}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"><Gauge size={17} aria-hidden="true" /></span>
            <span className="grid min-w-0 leading-tight"><strong className="truncate">Speed Monitoring</strong><small className="truncate text-muted-foreground">PT Great Giant Pineapple</small></span>
          </PageLink>
        </SidebarMenuButton> : <p className="px-2 py-2 text-sm font-semibold">Speed Monitoring</p>}
      </SidebarMenuItem></SidebarMenu>
      {isMobile && <Button variant="ghost" size="icon" aria-label="Tutup menu" onClick={() => setOpenMobile(false)}><X /></Button>}
    </SidebarHeader>
    <SidebarContent><nav aria-label="Navigasi dashboard">
      {navigationGroups.map(group => {
        const pages = group.pages.filter(([id]) => canAccess(user.role, id, permissions))
        if (!pages.length) return null
        return <SidebarGroup key={group.label}><SidebarGroupLabel>{group.label}</SidebarGroupLabel><SidebarGroupContent>
          <SidebarMenu>{pages.map(([id, label]) => {
            const Icon = icons[id]
            return <SidebarMenuItem key={id}><SidebarMenuButton asChild isActive={module === id} tooltip={label}>
              <PageLink module={id} title={label} onClick={followLink}><Icon aria-hidden="true" /><span>{label}</span></PageLink>
            </SidebarMenuButton></SidebarMenuItem>
          })}</SidebarMenu>
        </SidebarGroupContent></SidebarGroup>
      })}
    </nav></SidebarContent>
    <SidebarFooter className="flex-row items-center gap-1 border-t border-sidebar-border px-2.5 py-1.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-1">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Avatar size="sm" aria-hidden="true" className="size-7 rounded-md"><AvatarFallback className="rounded-md bg-sidebar-accent font-semibold text-sidebar-accent-foreground">{initials}</AvatarFallback></Avatar>
        <span className="grid min-w-0 gap-0.5 leading-tight group-data-[collapsible=icon]:sr-only" title={`${user.name} · ${roleName}`}><strong className="truncate text-xs">{user.name}</strong><small className="truncate text-[10px] text-muted-foreground">{roleName}</small></span>
      </div>
      <div className="flex shrink-0 items-center group-data-[collapsible=icon]:flex-col">
        <Tooltip><TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className={sidebarIcon} aria-label={themeAction} onClick={toggleTheme}><ThemeIcon aria-hidden="true" /></Button>
        </TooltipTrigger><TooltipContent>{themeAction}</TooltipContent></Tooltip>
        <Tooltip><TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className={sidebarIcon} aria-label="Keluar" onClick={() => void logout()}><LogOut aria-hidden="true" /></Button>
        </TooltipTrigger><TooltipContent>Keluar</TooltipContent></Tooltip>
      </div>
    </SidebarFooter>
    <SidebarRail />
  </Sidebar>
}

function SiteHeader({ title, group, user }: { title: string; group?: string; user: User }) {
  const { isMobile, openMobile, open } = useSidebar()
  const { dataUpdatedAt, isFetching, refetch } = useQuery(workspaceSnapshot(user))
  const refreshIcon = useRef<SVGSVGElement>(null)
  const refreshed = dataUpdatedAt ? new Date(dataUpdatedAt) : null

  async function refresh() {
    const icon = refreshIcon.current
    if (icon && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && icon.getAnimations().length === 0) {
      icon.animate([{ transform: 'rotate(0turn)' }, { transform: 'rotate(1turn)' }], {
        duration: 420,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      })
    }
    const result = await refetch()
    if (result.isError) toast.error('Data gagal dimuat ulang')
  }

  return <header className="app-header flex shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-5">
    <div className="flex min-w-0 items-center gap-2.5">
      <SidebarTrigger aria-label="Menu navigasi" aria-expanded={isMobile ? openMobile : open} className="size-10 shrink-0 md:size-7" />
      <Separator orientation="vertical" className="data-[orientation=vertical]:h-4" />
      {group && <span className="hidden shrink-0 text-sm text-muted-foreground md:inline">{group} /</span>}
      <h1 id="work-title" tabIndex={-1} className="text-[1.08rem] font-semibold leading-tight">{title}</h1>
    </div>
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
      <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums" role="status">
        <span className="sr-only sm:not-sr-only">{refreshed ? 'Diperbarui ' : 'Pembaruan data '}</span>
        {refreshed ? <time dateTime={refreshed.toISOString()}>{refreshClock.format(refreshed)} WIB</time> : '—'}
      </p>
      <Button type="button" variant="ghost" size="icon" className="size-10 text-muted-foreground md:size-7" aria-label="Muat ulang data" title="Muat ulang data" aria-busy={isFetching} disabled={isFetching} onClick={() => void refresh()}>
        <RefreshCw ref={refreshIcon} aria-hidden="true" className="origin-center" />
      </Button>
    </div>
  </header>
}

export function AppShell({ user, roleName, permissions, children }: { user: User; roleName: string; permissions: AccessPolicy; children: ReactNode }) {
  const pathname = useLocation({ select: location => location.pathname })
  const [, module = 'ringkasan', detail] = pathname.split('/')
  const group = navigationGroups.find(group => group.pages.some(([id]) => id === module))?.label
  const [open, setOpen] = useState(() => {
    try { return window.localStorage.getItem('speed-app-sidebar') !== 'closed' } catch { return true }
  })
  useEffect(() => { document.getElementById('work-title')?.focus({ preventScroll: true }) }, [pathname])

  return <SidebarProvider className="h-dvh min-h-0 overflow-hidden" open={open} onOpenChange={value => {
    setOpen(value)
    try { window.localStorage.setItem('speed-app-sidebar', value ? 'open' : 'closed') } catch { /* Keep state for this visit. */ }
  }} style={{ '--sidebar-width': '15rem' } as CSSProperties}>
    <a href="#main" className="sr-only z-50 rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Lewati ke konten utama</a>
    <AppSidebar user={user} roleName={roleName} module={module} permissions={permissions} />
    <SidebarInset className="min-h-0 min-w-0 overflow-hidden border">
      <SiteHeader title={moduleTitle(module, detail)} group={group} user={user} />
      <ScrollArea className="min-h-0 flex-1" viewportProps={{ id: 'main', role: 'region', 'aria-label': 'Konten dashboard', tabIndex: 0, 'data-scroll-restoration-id': 'workspace' }}>
        <div className="app-page mx-auto w-full min-w-0 max-w-[112rem] px-3 pt-3 pb-6 sm:px-5 sm:pt-5 sm:pb-8">{children}</div>
      </ScrollArea>
    </SidebarInset>
  </SidebarProvider>
}
