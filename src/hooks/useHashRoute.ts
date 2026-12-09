import { useEffect, useState } from 'react'

/** Roteamento por hash: compatível com GitHub Pages (sem 404 no refresh ou ao abrir pelo QR Code). */
export function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const rota = hash.replace(/^#/, '').split('?')[0] || '/'
  return { rota, hash }
}
