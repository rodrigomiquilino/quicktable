import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { DadosExportacao } from './exporters'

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
