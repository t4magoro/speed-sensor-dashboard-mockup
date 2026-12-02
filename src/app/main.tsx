import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import { restoreSession } from '@/data/api'
import { routeTree } from './routeTree.gen'
import { ThemeProvider } from './theme-provider'
import './styles/index.css'

const queryClient = new QueryClient({ defaultOptions: {
  queries: { networkMode: 'always', staleTime: 30_000, retry: false },
  mutations: { networkMode: 'always' },
} })
const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  scrollRestoration: true,
  scrollToTopSelectors: ['[data-scroll-restoration-id="workspace"]'],
  trailingSlash: 'never',
})

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}

await restoreSession()
createRoot(document.getElementById('root')!).render(
  <ThemeProvider><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ThemeProvider>,
)
