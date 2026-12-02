import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { MonitoringPage } from '@/features/monitoring/monitoring-page'
import { PageState } from './page-state'
import { workspaceSnapshot } from './workspace/query'
import type { WorkspacePageProps } from './workspace/types'

const SettingsPage = lazy(() => import('@/features/settings/settings-page').then(({ SettingsPage }) => ({ default: SettingsPage })))
const ViolationsPage = lazy(() => import('@/features/violations/violations-page').then(({ ViolationsPage }) => ({ default: ViolationsPage })))
const VehicleHistoryPage = lazy(() => import('@/features/vehicle-history/vehicle-history-page').then(({ VehicleHistoryPage }) => ({ default: VehicleHistoryPage })))
const ReportsPage = lazy(() => import('@/features/reports/reports-page').then(({ ReportsPage }) => ({ default: ReportsPage })))

function WorkspaceLoading() {
  return <div role="status" aria-label="Memuat data" className="grid gap-3"><Skeleton className="h-24" /><Skeleton className="h-56" /></div>
}

export function WorkspaceModule(props: Omit<WorkspacePageProps, 'data'>) {
  const { module, id, user } = props
  const query = useQuery(workspaceSnapshot(user))
  if (query.isPending) return <WorkspaceLoading />
  if (!query.data) return <PageState title="Data gagal dimuat" description={query.error?.message} onRetry={() => void query.refetch()} />
  const data = query.data
  if (id) {
    const items = module === 'titik' ? data.points : module === 'log' ? data.records : data.cases
    if (!items.some(item => item.id === id)) return <PageState title="404 · Rekaman tidak ditemukan" description="Rekaman tidak tersedia dalam data demo." />
  }
  const ready = { ...props, data }
  if (['ringkasan', 'titik', 'log', 'statistik'].includes(module)) return <MonitoringPage {...ready} />
  const Page = ['papan', 'pengaturan', 'pengguna', 'retensi', 'audit'].includes(module) ? SettingsPage
    : module === 'pelanggaran' ? ViolationsPage
    : ['cari-plat', 'berulang'].includes(module) ? VehicleHistoryPage
    : ReportsPage
  return <Suspense fallback={<WorkspaceLoading />}><Page {...ready} /></Suspense>
}
