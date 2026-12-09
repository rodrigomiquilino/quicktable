import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Abaixo de 768px a tabela vira lista de cartões e as ações vão para a barra inferior. */
export const useCelular = () => useMediaQuery('(max-width: 767px)')
