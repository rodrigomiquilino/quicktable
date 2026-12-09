import { normalizarTexto } from './normalize'
import type { SchemaMapping } from './types'

const PREFIXO = 'quicktable:mapping:'

/** Assinatura estável do cabeçalho (independe da ordem das colunas). */
export function assinaturaCabecalho(cabecalhos: string[]): string {
  const base = cabecalhos.map(normalizarTexto).filter(Boolean).sort().join('|')
  let h = 0x811c9dc5
  for (let i = 0; i < base.length; i++) {
    h ^= base.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function salvarMapping(cabecalhos: string[], m: SchemaMapping) {
  storage()?.setItem(PREFIXO + assinaturaCabecalho(cabecalhos), JSON.stringify(m))
}

export function esquecerMapping(cabecalhos: string[]) {
  storage()?.removeItem(PREFIXO + assinaturaCabecalho(cabecalhos))
}

/** Retorna o mapeamento salvo se todas as colunas referenciadas ainda existirem. */
export function carregarMapping(cabecalhos: string[]): SchemaMapping | null {
  const s = storage()?.getItem(PREFIXO + assinaturaCabecalho(cabecalhos))
  if (!s) return null
  try {
    const m = JSON.parse(s) as SchemaMapping
    const existe = new Set(cabecalhos)
    const refs = [m.codigo, m.nome, m.quantidade, m.lote, m.validade, m.loteValidade, ...m.dimensoesAgrupaveis].filter(
      Boolean,
    ) as string[]
    if (!m.quantidade || !refs.every((r) => existe.has(r))) return null
    return { ...m, colunasExtras: cabecalhos.filter((c) => !refs.includes(c)) }
  } catch {
    return null
  }
}

/** Quantos ajustes de colunas estão salvos neste navegador (só nomes de colunas, nunca dados). */
export function contarMappingsSalvos(): number {
  const s = storage()
  if (!s) return 0
  let n = 0
  for (let i = 0; i < s.length; i++) if (s.key(i)?.startsWith(PREFIXO)) n++
  return n
}

/** Apaga tudo o que o app guardou neste navegador. */
export function apagarTudo() {
  const s = storage()
  if (!s) return
  const chaves: string[] = []
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)
    if (k?.startsWith('quicktable:')) chaves.push(k)
  }
  chaves.forEach((k) => s.removeItem(k))
}
