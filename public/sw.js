/*
 * Service worker do quickTable: só deixa o app abrir sem internet.
 *
 * - Guarda apenas os arquivos do próprio app (HTML, JS, CSS, ícones, exemplos fictícios).
 * - As planilhas do usuário nunca passam por aqui: elas são lidas do aparelho, não baixadas.
 * - Rede primeiro: com internet, sempre pega a versão mais nova; o cache só entra offline.
 */
const CACHE = 'quicktable-v1'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copia = res.clone()
          // a URL é guardada sem o "#...", então dados de QR Code nunca vão para o cache
          caches.open(CACHE).then((c) => c.put(req, copia))
        }
        return res
      })
      .catch(() =>
        caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./') : Response.error())),
      ),
  )
})
