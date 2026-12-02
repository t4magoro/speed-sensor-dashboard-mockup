import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { Toaster } from '@/components/ui/sonner'
import { PageState } from '../page-state'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => <><Outlet /><Toaster richColors position="bottom-right" /></>,
  notFoundComponent: () => <PageState title="404 · Halaman tidak ditemukan" description="Periksa alamat halaman atau kembali ke ringkasan." />,
})
