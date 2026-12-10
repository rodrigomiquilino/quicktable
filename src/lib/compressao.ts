import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'

/**
 * Compressão do texto que vai no link do QR Code: deflate nativo do navegador + base64url,
 * com lz-string como alternativa para navegadores sem CompressionStream.
 */

const temDeflate = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

export function paraBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function deBase64Url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const out = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const buf = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer()
  return new Uint8Array(buf)
}

/** Comprime o JSON (deflate nativo quando existe; lz-string como alternativa). */
export async function comprimir(json: string): Promise<{ c: 'd' | 'l'; texto: string }> {
  if (temDeflate()) {
    const bytes = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'))
    return { c: 'd', texto: paraBase64Url(bytes) }
  }
  return { c: 'l', texto: compressToEncodedURIComponent(json) }
}

export async function descomprimir(c: 'd' | 'l', texto: string): Promise<string> {
  if (c === 'd') {
    const bytes = await pipe(deBase64Url(texto), new DecompressionStream('deflate-raw'))
    return new TextDecoder().decode(bytes)
  }
  const s = decompressFromEncodedURIComponent(texto)
  if (!s) throw new Error('Dados corrompidos.')
  return s
}

