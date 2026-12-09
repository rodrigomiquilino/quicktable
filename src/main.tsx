import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { aplicarTema, temaDoSistema } from './hooks/useTema'

// aplica o tema antes do primeiro render (evita o "flash" branco no modo escuro)
aplicarTema(temaDoSistema())

// app instalável e offline (só em produção; em dev o SW atrapalharia o hot reload)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
