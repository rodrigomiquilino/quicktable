import { RE_LOTE_VALIDADE, canonicoDimensao, extrairLinhasDados } from './inference'
import { dataParaTempo, ehData, normalizarCelula, parseNumero, vazio } from './normalize'
import { CHAVE, type Celula, type EstruturaDetectada, type RegistroAdaptado, type SchemaMapping } from './types'

/** Separa "ABC123 - 31/12/2026" em lote e validade. Sem data reconhecível, tudo vira lote. */
export function separarLoteValidade(v: unknown): { lote: string; validade: string } {
  const s = String(normalizarCelula(v) ?? '').trim()
  if (!s) return { lote: '', validade: '' }
  const rotulado = /lote\s*:?\s*(.+?)\s*[-–|;,]?\s*(?:val(?:idade)?|venc(?:imento)?)\.?\s*:?\s*(.+)$/i.exec(s)
  if (rotulado) return { lote: rotulado[1].trim(), validade: normalizarValidade(rotulado[2]) }
  const m = RE_LOTE_VALIDADE.exec(s)
  if (m && ehData(m[2])) return { lote: m[1].trim(), validade: normalizarValidade(m[2]) }
  if (ehData(s)) return { lote: '', validade: normalizarValidade(s) }
  return { lote: s, validade: '' }
}

/** Validade padronizada como dd/mm/aaaa (ou mm/aaaa quando só há mês/ano). */
export function normalizarValidade(v: unknown): string {
  const s = String(normalizarCelula(v) ?? '').trim()
  if (!s) return ''
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  const d = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s)
  if (d) {
    const ano = d[3].length === 2 ? `20${d[3]}` : d[3]
    return `${d[1].padStart(2, '0')}/${d[2].padStart(2, '0')}/${ano}`
  }
  const ma = /^(\d{1,2})[/.-](\d{4})$/.exec(s)
  if (ma) return `${ma[1].padStart(2, '0')}/${ma[2]}`
  return s
}

export interface ResultadoAdaptacao {
  registros: RegistroAdaptado[]
  linhasIgnoradas: number
  /** linhas com produto mas quantidade vazia ou ilegível (entram com 0 e geram aviso) */
  quantidadesInvalidas: number
  /** comparação com a linha "Total" do próprio relatório, quando existe */
  conferencia?: Conferencia
}

export interface Conferencia {
  informado: number
  calculado: number
  confere: boolean
}

/**
 * Converte as linhas brutas em RegistroAdaptado usando o SchemaMapping.
 * Todas as colunas são preservadas em `campos` (valores normalizados) e `raw` (valores originais).
 */
export function adaptarLinhas(
  linhas: Celula[][],
  estrutura: Pick<EstruturaDetectada, 'linhaCabecalho' | 'cabecalhos' | 'separadorDecimal' | 'numericas'>,
  mapping: SchemaMapping,
  opcoes: { fonteId: string; arquivo: string },
): ResultadoAdaptacao {
  const { cabecalhos, separadorDecimal: dec } = estrutura
  const idx = new Map(cabecalhos.map((c, i) => [c, i]))
  const col = (nome?: string) => (nome && idx.has(nome) ? idx.get(nome)! : -1)
  const iQtd = col(mapping.quantidade)
  const iCod = col(mapping.codigo)
  const iNome = col(mapping.nome)
  const iLote = col(mapping.lote)
  const iVal = col(mapping.validade)
  const iLV = col(mapping.loteValidade)
  const numericas = new Set([...estrutura.numericas, mapping.quantidade])

  const { dados, ignoradas, totais } = extrairLinhasDados(linhas, estrutura.linhaCabecalho)
  let linhasIgnoradas = ignoradas
  let quantidadesInvalidas = 0
  const registros: RegistroAdaptado[] = []

  dados.forEach((l, n) => {
    const qtdBruta = iQtd >= 0 ? l[iQtd] : null
    const quantidade = parseNumero(qtdBruta, dec)
    const nome = iNome >= 0 ? String(l[iNome] ?? '').trim() : ''
    const codigo = iCod >= 0 ? String(l[iCod] ?? '').trim() : ''
    // linha sem quantidade e sem identificação => provavelmente subtítulo/agrupador do relatório
    if (quantidade === null && !nome && !codigo) {
      linhasIgnoradas++
      return
    }
    if (quantidade === null) quantidadesInvalidas++
    let lote = iLote >= 0 ? String(l[iLote] ?? '').trim() : ''
    let validade = iVal >= 0 ? normalizarValidade(l[iVal]) : ''
    if (iLV >= 0 && (!lote || !validade)) {
      const sep = separarLoteValidade(l[iLV])
      lote ||= sep.lote
      validade ||= sep.validade
    }
    const campos: RegistroAdaptado['campos'] = {}
    const raw: RegistroAdaptado['raw'] = {}
    cabecalhos.forEach((c, i) => {
      const v = l[i] ?? null
      raw[c] = v
      if (vazio(v)) campos[c] = null
      else if (numericas.has(c)) campos[c] = parseNumero(v, dec) ?? v
      else campos[c] = v
    })
    // dimensões equivalentes entre relatórios ganham também o nome canônico, para agrupar e filtrar juntas
    for (const d of mapping.dimensoesAgrupaveis) {
      const canon = canonicoDimensao(d)
      if (canon !== d && !(canon in campos)) campos[canon] = campos[d]
    }
    campos[CHAVE.arquivo] = opcoes.arquivo
    registros.push({
      id: `${opcoes.fonteId}:${estrutura.linhaCabecalho + 1 + n}`,
      codigo,
      nome,
      quantidade: quantidade ?? 0,
      lote,
      validade,
      campos,
      raw,
    })
  })
  return { registros, linhasIgnoradas, quantidadesInvalidas, conferencia: conferir(totais, iQtd, dec, registros) }
}

const arred = (n: number) => Math.round(n * 1e6) / 1e6

/**
 * Confere a soma calculada com a linha de total do relatório. Com várias linhas de total
 * (subtotais + total geral), basta uma delas bater com a soma; senão, compara com a última.
 */
export function conferir(totais: Celula[][], iQtd: number, dec: ',' | '.', registros: RegistroAdaptado[]): Conferencia | undefined {
  if (iQtd < 0 || !totais.length) return undefined
  const valores = totais.map((l) => parseNumero(l[iQtd], dec)).filter((v): v is number => v !== null)
  if (!valores.length) return undefined
  const calculado = arred(registros.reduce((s, r) => s + r.quantidade, 0))
  const igual = valores.find((v) => Math.abs(arred(v) - calculado) < 1e-6)
  const informado = igual ?? valores[valores.length - 1]
  return { informado, calculado, confere: igual !== undefined }
}

/** Dias até a validade (negativo = vencido). null se não houver data reconhecível. */
export function diasParaVencer(validade: string, hoje = Date.now()): number | null {
  if (!validade) return null
  const t = dataParaTempo(validade)
  if (t === null) return null
  return Math.floor((t - hoje) / 86_400_000)
}
