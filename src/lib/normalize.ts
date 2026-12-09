import type { Celula } from './types'

/** minúsculas, sem acentos, sem pontuação, espaços colapsados. */
export function normalizarTexto(v: unknown): string {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export const vazio = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')

/**
 * Descobre o separador decimal predominante numa amostra de textos numéricos.
 * "1.234,56" / "12,5" => ','   |   "1,234.56" / "12.5" => '.'
 * Sem evidência, assume ',' (relatórios brasileiros).
 */
export function detectarSeparadorDecimal(valores: unknown[]): ',' | '.' {
  let virgula = 0
  let ponto = 0
  for (const v of valores) {
    if (typeof v !== 'string') continue
    const s = v.replace(/\s/g, '')
    if (/\d\.\d{3},\d+$/.test(s) || /^-?\d+,\d{1,2}$/.test(s) || /^-?\d+,\d{4,}$/.test(s)) virgula++
    else if (/\d,\d{3}\.\d+$/.test(s) || /^-?\d+\.\d{1,2}$/.test(s) || /^-?\d+\.\d{4,}$/.test(s)) ponto++
  }
  return ponto > virgula ? '.' : ','
}

/**
 * Converte texto/número em número considerando o separador decimal.
 * Aceita "1.234,56", "1,234.56", "R$ 10,00", "(12)", "-3", "15 UN", "12%".
 * Retorna null se não for numérico.
 */
export function parseNumero(v: unknown, decimal: ',' | '.' = ','): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  let s = v.trim()
  if (!s) return null
  let negativo = false
  if (/^\(.*\)$/.test(s)) {
    negativo = true
    s = s.slice(1, -1)
  }
  s = s.replace(/^R\$\s*/i, '').replace(/\s*(un|und|unid|cx|cp|comp|fr|amp|%)\.?$/i, '').replace(/\s/g, '')
  if (s.startsWith('-')) {
    negativo = !negativo
    s = s.slice(1)
  } else if (s.startsWith('+')) s = s.slice(1)
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null

  const milhar = decimal === ',' ? '.' : ','
  const temDec = s.includes(decimal)
  const temMil = s.includes(milhar)
  let n: number
  if (temDec && temMil) {
    // o que aparece por último é o decimal
    const ultimoDec = s.lastIndexOf(decimal)
    const ultimoMil = s.lastIndexOf(milhar)
    const dec = ultimoDec > ultimoMil ? decimal : milhar
    const mil = dec === ',' ? '.' : ','
    n = Number(s.split(mil).join('').replace(dec, '.'))
  } else if (temDec) {
    const partes = s.split(decimal)
    // "1.234.567" com decimal '.' => vários pontos = milhar
    if (partes.length > 2) n = Number(partes.join(''))
    else n = Number(s.replace(decimal, '.'))
  } else if (temMil) {
    const partes = s.split(milhar)
    // "1.234" com decimal ',' => milhar se grupos de 3 dígitos
    if (partes.slice(1).every((p) => p.length === 3)) n = Number(partes.join(''))
    else if (partes.length === 2) n = Number(s.replace(milhar, '.'))
    else return null
  } else n = Number(s)
  if (!Number.isFinite(n)) return null
  return negativo ? -n : n
}

export const ehNumerico = (v: unknown, decimal: ',' | '.' = ',') => parseNumero(v, decimal) !== null

const RE_DATA = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/
const RE_MES_ANO = /^(\d{1,2})[/.-](\d{4})$/
const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/

export function ehData(v: unknown): boolean {
  if (typeof v !== 'string') return false
  const s = v.trim()
  return RE_DATA.test(s) || RE_MES_ANO.test(s) || RE_ISO.test(s)
}

/** Converte data em texto para timestamp (para ordenar / calcular vencimento). MM/AAAA => último dia do mês. */
export function dataParaTempo(v: string): number | null {
  const s = v.trim()
  let m = RE_ISO.exec(s)
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3])
  m = RE_DATA.exec(s)
  if (m) {
    let ano = +m[3]
    if (ano < 100) ano += 2000
    return Date.UTC(ano, +m[2] - 1, +m[1])
  }
  m = RE_MES_ANO.exec(s)
  if (m) return Date.UTC(+m[2], +m[1], 0)
  return null
}

const dd = (n: number) => String(n).padStart(2, '0')

/** Formata Date (vinda do SheetJS) como dd/mm/aaaa, arredondando ruído de fuso. */
export function formatarData(d: Date): string {
  const r = new Date(Math.round(d.getTime() / 60000) * 60000)
  return `${dd(r.getDate())}/${dd(r.getMonth() + 1)}/${r.getFullYear()}`
}

/** Normaliza uma célula crua do SheetJS em Celula. */
export function normalizarCelula(v: unknown): Celula {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : formatarData(v)
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  const s = String(v).replace(/ /g, ' ').trim()
  return s === '' ? null : s
}

export const formatarNumero = (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
