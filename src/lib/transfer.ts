import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { DadosExportacao } from './exporters'
import type { PayloadQr } from './qr'

/**
 * Transferência por QR Code animado: quando os dados não cabem em um QR só, eles são
 * comprimidos e fatiados em vários quadros que o computador exibe em sequência (em loop).
 * O celular lê os quadros pela câmera, em qualquer ordem, até ter todos. Nada passa por servidor.
 *
 * Formato de cada quadro (texto):  QT1|<id>|<i>|<n>|<c>|<hash>|<pedaço>
 *   id    sessão de transferência (evita misturar duas transmissões)
 *   i/n   índice do quadro (0..n-1) e total
 *   c     compressão: "d" = deflate-raw + base64url  |  "l" = lz-string
 *   hash  FNV-1a do texto completo, para conferir a integridade no fim
 */

export const PREFIXO_QUADRO = 'QT1'

export interface Quadro {
  id: string
  i: number
  n: number
  c: 'd' | 'l'
  hash: string
  pedaco: string
}

export function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

const temDeflate = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

function paraBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function deBase64Url(s: string): Uint8Array {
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

const idAleatorio = () => Math.random().toString(36).slice(2, 6)

/** Gera os quadros do QR animado. `tamanho` = caracteres de dados por quadro. */
export async function gerarQuadros(d: DadosExportacao, nome: string, tamanho = 700): Promise<string[]> {
  const p: PayloadQr = { v: 1, n: nome, c: d.cabecalhos, l: d.linhas }
  const { c, texto } = await comprimir(JSON.stringify(p))
  const id = idAleatorio()
  const hash = fnv1a(texto)
  const n = Math.max(1, Math.ceil(texto.length / tamanho))
  return Array.from({ length: n }, (_, i) =>
    [PREFIXO_QUADRO, id, i, n, c, hash, texto.slice(i * tamanho, (i + 1) * tamanho)].join('|'),
  )
}

export function lerQuadro(s: string): Quadro | null {
  const partes = s.split('|')
  if (partes.length !== 7 || partes[0] !== PREFIXO_QUADRO) return null
  const [, id, i, n, c, hash, pedaco] = partes
  const ii = Number(i)
  const nn = Number(n)
  if (!Number.isInteger(ii) || !Number.isInteger(nn) || ii < 0 || ii >= nn || (c !== 'd' && c !== 'l')) return null
  return { id, i: ii, n: nn, c, hash, pedaco }
}

/** Junta quadros recebidos (em qualquer ordem, com repetições). */
export class Receptor {
  id: string | null = null
  n = 0
  c: 'd' | 'l' = 'd'
  hash = ''
  pedacos = new Map<number, string>()

  /** Retorna true se o quadro era novo. Um quadro de outra transmissão reinicia a recepção. */
  adicionar(q: Quadro): boolean {
    if (this.id !== q.id) {
      this.id = q.id
      this.n = q.n
      this.c = q.c
      this.hash = q.hash
      this.pedacos.clear()
    }
    if (this.pedacos.has(q.i)) return false
    this.pedacos.set(q.i, q.pedaco)
    return true
  }

  get recebidos() {
    return this.pedacos.size
  }

  get completo() {
    return this.n > 0 && this.pedacos.size === this.n
  }

  async montar(): Promise<PayloadQr> {
    if (!this.completo) throw new Error('Ainda faltam quadros.')
    const texto = Array.from({ length: this.n }, (_, i) => this.pedacos.get(i)!).join('')
    if (fnv1a(texto) !== this.hash) throw new Error('Os dados chegaram corrompidos. Tente ler de novo.')
    const p = JSON.parse(await descomprimir(this.c, texto)) as PayloadQr
    if (p.v !== 1 || !Array.isArray(p.c) || !Array.isArray(p.l)) throw new Error('Formato de dados não reconhecido.')
    return p
  }
}
