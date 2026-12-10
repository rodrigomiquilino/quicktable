import { lazy, Suspense } from 'react'
import { useHashRoute } from '@/hooks/useHashRoute'
import HomePage from '@/pages/HomePage'

// a página de exportação é carregada sob demanda: o celular baixa só o necessário
const ExportPage = lazy(() => import('@/pages/ExportPage'))

export default function App() {
  const { rota, hash } = useHashRoute()
  if (rota.startsWith('/export') || rota === '/e' || rota === '/l')
    return (
      <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Carregando…</p>}>
        <ExportPage hash={hash} />
      </Suspense>
    )
  return <HomePage />
}
