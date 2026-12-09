import { useEffect, useState } from 'react'

export type Tema = 'claro' | 'escuro'

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export function aplicarTema(t: Tema) {
  document.documentElement.classList.toggle('dark', t === 'escuro')
  document.documentElement.style.colorScheme = t === 'escuro' ? 'dark' : 'light'
  // barra de status do celular / barra de título do app instalado acompanha o tema escolhido
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = t === 'escuro' ? '#171717' : '#ffffff'
    m.removeAttribute('media')
  })
}

export const temaDoSistema = (): Tema => (media().matches ? 'escuro' : 'claro')

/**
 * Segue o tema do sistema e permite alternar durante a sessão.
 * De propósito não grava a escolha: o app não guarda nada além do que o usuário pede.
 */
export function useTema() {
  const [tema, setTema] = useState<Tema>(temaDoSistema)
  const [manual, setManual] = useState(false)

  useEffect(() => aplicarTema(tema), [tema])

  useEffect(() => {
    if (manual) return
    const m = media()
    const on = () => setTema(m.matches ? 'escuro' : 'claro')
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [manual])

  const alternar = () => {
    setManual(true)
    setTema((t) => (t === 'escuro' ? 'claro' : 'escuro'))
  }
  return { tema, alternar }
}
