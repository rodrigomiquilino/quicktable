import { dataParaTempo } from './normalize'
import { CHAVE, type LinhaAgrupadaDinamica, type RegistroAdaptado } from './types'

export const VAZIO = '(vazio)'

export function valorChave(r: RegistroAdaptado, chave: string): string {
  let v: unknown
  switch (chave) {
    case CHAVE.codigo:
      v = r.codigo
      break
    case CHAVE.nome:
      v = r.nome
      break
    case CHAVE.lote:
      v = r.lote
      break
    case CHAVE.validade:
      v = r.validade
      break
    default:
      v = r.campos[chave]
  }
  const s = v === null || v === undefined ? '' : String(v).trim()
  return s || VAZIO
}

export type FiltrosDimensao = Record<string, string[]>

/** Aplica filtros por dimensão (antes da soma, para que os totais reflitam o filtro). */
export function filtrarRegistros(registros: RegistroAdaptado[], filtros: FiltrosDimensao): RegistroAdaptado[] {
  const ativos = Object.entries(filtros).filter(([, v]) => v.length > 0)
  if (!ativos.length) return registros
  const sets = ativos.map(([k, v]) => [k, new Set(v)] as const)
  return registros.filter((r) => sets.every(([k, s]) => s.has(valorChave(r, k))))
}

const ordenarValidades = (vs: string[]) =>
  vs.sort((a, b) => (dataParaTempo(a) ?? Infinity) - (dataParaTempo(b) ?? Infinity))

/** Soma as movimentações por combinação de chaves de agrupamento. */
export function consolidar(
  registros: RegistroAdaptado[],
  chaves: string[],
  colunasNumericas: string[] = [],
): LinhaAgrupadaDinamica[] {
  const grupos = new Map<string, LinhaAgrupadaDinamica & { _lotes: Set<string>; _vals: Set<string> }>()
  for (const r of registros) {
    const valores = chaves.map((k) => valorChave(r, k))
    const groupKey = valores.join('\u001f')
    let g = grupos.get(groupKey)
    if (!g) {
      g = {
        groupKey,
        isAgrupada: true,
        chavesAgrupamento: chaves,
        valoresAgrupamento: Object.fromEntries(chaves.map((k, i) => [k, valores[i]])),
        quantidadeTotal: 0,
        totalMovimentos: 0,
        lotesResumo: [],
        validadesResumo: [],
        totaisSecundarios: Object.fromEntries(colunasNumericas.map((c) => [c, 0])),
        subRows: [],
        _lotes: new Set(),
        _vals: new Set(),
      }
      grupos.set(groupKey, g)
    }
    g.quantidadeTotal += r.quantidade
    g.totalMovimentos++
    g.subRows.push(r)
    if (r.lote) g._lotes.add(r.lote)
    if (r.validade) g._vals.add(r.validade)
    for (const c of colunasNumericas) {
      const v = r.campos[c]
      if (typeof v === 'number') g.totaisSecundarios[c] += v
    }
  }
  return [...grupos.values()].map(({ _lotes, _vals, ...g }) => ({
    ...g,
    // evita ruído de ponto flutuante (0.1 + 0.2)
    quantidadeTotal: Math.round(g.quantidadeTotal * 1e6) / 1e6,
    lotesResumo: [..._lotes].sort(),
    validadesResumo: ordenarValidades([..._vals]),
  }))
}

/** Valores distintos de uma chave (para montar os filtros), com contagem. */
export function valoresDistintos(registros: RegistroAdaptado[], chave: string): { valor: string; n: number }[] {
  const m = new Map<string, number>()
  for (const r of registros) {
    const v = valorChave(r, chave)
    m.set(v, (m.get(v) ?? 0) + 1)
  }
  return [...m.entries()].map(([valor, n]) => ({ valor, n })).sort((a, b) => a.valor.localeCompare(b.valor, 'pt-BR'))
}
