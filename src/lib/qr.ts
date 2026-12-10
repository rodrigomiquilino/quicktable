import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { DadosExportacao } from './exporters'
import { comprimir, descomprimir } from './compressao'

/**
 * Limites da URL no QR Code.
 * Um QR versão 40 com correção "L" comporta ~2.953 bytes, mas câmeras de celular leem com
 * folga até ~1.200 caracteres. Acima disso a leitura fica instável; acima do máximo, nem gera.
 */
export const LIMITE_SEGURO = 1200
export const LIMITE_MAXIMO = 2900

export interface PayloadQr {
  v: 1
  /** nome do arquivo (sem extensão) */
  n: string
  c: string[]
  l: (string | number)[][]
}

export function codificarPayload(d: DadosExportacao, nome: string): string {
  const p: PayloadQr = { v: 1, n: nome, c: d.cabecalhos, l: d.linhas }
  return compressToEncodedURIComponent(JSON.stringify(p))
}

export function decodificarPayload(s: string): PayloadQr {
  const json = decompressFromEncodedURIComponent(s)
  if (!json) throw new Error('Dados do QR Code inválidos ou incompletos.')
  const p = JSON.parse(json) as PayloadQr
  if (p.v !== 1 || !Array.isArray(p.c) || !Array.isArray(p.l)) throw new Error('Formato de dados não reconhecido.')
  return p
}

/** URL base do app (funciona em https://user.github.io/repo/ e em domínio próprio). */
export function urlBase(loc: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return loc.origin + loc.pathname
}

export function montarUrlExport(base: string, dados: string, formato: 'xlsx' | 'csv'): string {
  return `${base}#/export?f=${formato}&d=${dados}`
}

/**
 * Lê os parâmetros da rota hash "#/export?f=..&d=..".
 * Não usa URLSearchParams porque ele converteria o "+" do lz-string em espaço.
 */
export function lerParametrosHash(hash: string): Record<string, string> {
  const i = hash.indexOf('?')
  if (i < 0) return {}
  const out: Record<string, string> = {}
  for (const par of hash.slice(i + 1).split('&')) {
    const j = par.indexOf('=')
    if (j > 0) out[par.slice(0, j)] = par.slice(j + 1)
  }
  return out
}

export type NivelTamanho = 'ok' | 'alerta' | 'excedido'
export const avaliarTamanho = (url: string): NivelTamanho =>
  url.length <= LIMITE_SEGURO ? 'ok' : url.length <= LIMITE_MAXIMO ? 'alerta' : 'excedido'

/* ------------------------------------------------------------------ *
 * Link compacto (v2): os dados vão por coluna, com dicionário para    *
 * valores repetidos, e comprimidos com deflate. Fica ~45% menor que   *
 * o formato v1 (lz-string por linha), então o QR fica bem menos denso *
 * ------------------------------------------------------------------ */

type Coluna = (string | number)[] | { d: (string | number)[]; i: number[] }
interface PayloadV2 {
  v: 2
  c: string[]
  k: Coluna[]
  r: number
}

export function paraColunas(d: DadosExportacao): PayloadV2 {
  const k = d.cabecalhos.map((_, j): Coluna => {
    const col = d.linhas.map((l) => l[j] ?? '')
    const dic = [...new Set(col)]
    if (dic.length > col.length * 0.6) return col
    const pos = new Map(dic.map((v, i) => [v, i]))
    return { d: dic, i: col.map((v) => pos.get(v)!) }
  })
  return { v: 2, c: d.cabecalhos, k, r: d.linhas.length }
}

export function deColunas(p: PayloadV2): DadosExportacao {
  if (p.v !== 2 || !Array.isArray(p.c) || !Array.isArray(p.k) || p.k.length !== p.c.length)
    throw new Error('Formato de dados não reconhecido.')
  const cols = p.k.map((c) => (Array.isArray(c) ? c : c.i.map((i) => c.d[i])))
  if (cols.some((c) => c.length !== p.r)) throw new Error('Os dados chegaram incompletos.')
  return { cabecalhos: p.c, linhas: Array.from({ length: p.r }, (_, i) => cols.map((c) => c[i])) }
}

/** Texto curto para o link: 1º caractere = compressão ("d" deflate, "l" lz-string). */
export async function empacotar(d: DadosExportacao): Promise<string> {
  const { c, texto } = await comprimir(JSON.stringify(paraColunas(d)))
  return c + texto
}

export async function desempacotar(z: string): Promise<DadosExportacao> {
  const c = z[0]
  if (c !== 'd' && c !== 'l') throw new Error('Dados do QR Code inválidos ou incompletos.')
  let json: string
  try {
    json = await descomprimir(c, z.slice(1))
  } catch {
    throw new Error('Dados do QR Code inválidos ou incompletos.')
  }
  return deColunas(JSON.parse(json) as PayloadV2)
}

/** Link curto: #/e?f=x|c&z=<dados>. O nome do arquivo é gerado no celular. */
export const montarUrlCompacta = (base: string, z: string, formato: 'xlsx' | 'csv') =>
  `${base}#/e?f=${formato === 'csv' ? 'c' : 'x'}&z=${z}`
