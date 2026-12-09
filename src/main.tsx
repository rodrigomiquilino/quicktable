import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { aplicarTema, temaDoSistema } from './hooks/useTema'

// aplica o tema antes do primeiro render (evita o "flash" branco no modo escuro)
aplicarTema(temaDoSistema())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
