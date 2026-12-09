import {
  detectarSeparadorDecimal,
  ehData,
  normalizarTexto,
  parseNumero,
  vazio,
} from './normalize'
import type { Celula, EstruturaDetectada, PapelColuna, SchemaMapping } from './types'

/* ------------------------------------------------------------------ */
/* Dicionário de sinônimos (já normalizados: sem acento, minúsculas)   */
/* A ordem importa: termos no início da lista têm prioridade maior.    */
/* ------------------------------------------------------------------ */

export const SINONIMOS = {
  codigo: [
    'codigo', 'cod', 'codigo produto', 'cod produto', 'codigo do produto', 'cod item', 'codigo item',
    'codigo material', 'cod material', 'sku', 'id produto', 'catmat', 'codigo br', 'cod br', 'referencia', 'ref',
  ],
  nome: [
    'medicamento', 'nome medicamento', 'nome do medicamento', 'produto', 'nome produto', 'nome do produto',
    'descricao', 'descricao produto', 'descricao do produto', 'item', 'material', 'insumo', 'especificacao',
    'denominacao', 'nome',
  ],
  quantidade: [
    'dispensado', 'dispensada', 'qtd dispensada', 'qtde dispensada', 'quantidade dispensada', 'qt dispensada',
    'saida', 'saidas', 'qtd saida', 'qtde saida', 'quantidade saida', 'quantidade de saida', 'consumo',
    'qtd consumida', 'quantidade', 'qtd', 'qtde', 'quant', 'qt', 'total',
  ],
  lote: ['lote', 'n lote', 'no lote', 'numero lote', 'numero do lote', 'num lote'],
  validade: [
    'validade', 'data validade', 'data de validade', 'dt validade', 'vencimento', 'data vencimento',
    'data de vencimento', 'dt venc', 'venc', 'val',
  ],
  dimensao: [
    'setor', 'unidade de saude', 'unidade saude', 'unidade', 'ubs', 'estabelecimento', 'farmacia', 'apresentacao',
    'forma farmaceutica', 'tipo', 'tipo de saida', 'tipo movimento', 'usuario', 'operador', 'responsavel',
    'destino', 'origem', 'almoxarifado', 'deposito', 'unidade medida', 'unidade de medida', 'un', 'und',
    'categoria', 'classe', 'grupo', 'subgrupo', 'local', 'paciente', 'prescritor', 'especialidade', 'programa',
    'fabricante', 'laboratorio', 'data', 'data saida', 'data da saida', 'data movimento', 'mes', 'competencia',
    'periodo', 'centro de custo', 'departamento', 'municipio', 'posto', 'cid', 'sexo',
  ],
} as const

/** Termos que, numa coluna numérica, indicam que ela NÃO é a quantidade de saída. */
const NAO_QUANTIDADE = [
  'estoque', 'saldo', 'valor', 'preco', 'custo', 'solicitad', 'pedid', 'minimo', 'maximo', 'media', 'medio',
  'entrada', 'idade', 'codigo', 'cod', 'cns', 'cpf', 'telefone', 'ano', 'mes', 'dias',
]

/** Pontua o quanto um cabeçalho normalizado casa com uma lista de termos (0 = não casa). */
export function pontuarSinonimo(cabecalhoNorm: string, termos: readonly string[]): number {
  if (!cabecalhoNorm) return 0
  const n = termos.length
  let melhor = 0
  termos.forEach((t, i) => {
    const prioridade = 1 + (n - i) / n // 1..2
    let base = 0
    if (cabecalhoNorm === t) base = 3
    else if (cabecalhoNorm.startsWith(t + ' ')) base = 2
    else if (` ${cabecalhoNorm} `.includes(` ${t} `)) base = 1
    if (base) melhor = Math.max(melhor, base * prioridade)
  })
  return melhor
}

const TODOS_TERMOS = [
  ...SINONIMOS.codigo,
  ...SINONIMOS.nome,
  ...SINONIMOS.quantidade,
  ...SINONIMOS.lote,
  ...SINONIMOS.validade,
  ...SINONIMOS.dimensao,
]

const MARCADOR_VAZIO = /^(-+|—|–|\.|n\/?d|n\/?a|s\/?n|x)$/i

const RE_TOTAL = /^(total|totais|subtotal|sub total|total geral|soma|totalizador|resumo)( |$)/

export const linhaVazia = (l: Celula[] | undefined) => !l || l.every(vazio)

export function ehLinhaDeTotal(l: Celula[]): boolean {
  return l.some((c) => typeof c === 'string' && RE_TOTAL.test(normalizarTexto(c)))
}

/* ------------------------------------------------------------------ */
/* 1. Descoberta da linha de cabeçalho                                 */
/* ------------------------------------------------------------------ */

export function pontuarLinhaCabecalho(linhas: Celula[][], i: number): number {
  const l = linhas[i] ?? []
  const preenchidas = l.filter((c) => !vazio(c))
  if (preenchidas.length < 2) return -1
  const textos = preenchidas.filter(
    (c) => typeof c === 'string' && parseNumero(c) === null && !ehData(c),
  ) as string[]
  if (textos.length < 2) return -1
  if (ehLinhaDeTotal(l)) return -1
  const norm = textos.map(normalizarTexto)
  const sinonimos = norm.filter((t) => pontuarSinonimo(t, TODOS_TERMOS) > 0).length
  const distintos = new Set(norm).size
  let score = textos.length + sinonimos * 4
  if (textos.length === preenchidas.length) score += 2
  if (distintos < norm.length) score -= norm.length - distintos
  // cabeçalhos costumam ser curtos
  const longos = textos.filter((t) => t.length > 40).length
  score -= longos * 2
  // linhas de dados abaixo, com largura parecida
  let abaixo = 0
  for (let j = i + 1; j < Math.min(linhas.length, i + 6); j++) {
    const n = (linhas[j] ?? []).filter((c) => !vazio(c)).length
    if (n >= Math.max(2, preenchidas.length * 0.5)) abaixo++
  }
  score += abaixo
  return score
}

export function detectarLinhaCabecalho(linhas: Celula[][], maxLinhas = 30): number {
  let melhor = -1
  let melhorScore = -Infinity
  for (let i = 0; i < Math.min(linhas.length, maxLinhas); i++) {
    const s = pontuarLinhaCabecalho(linhas, i)
    if (s > melhorScore) {
      melhorScore = s
      melhor = i
    }
  }
  return melhorScore < 0 ? 0 : melhor
}

/** Gera nomes de cabeçalho únicos e não vazios. */
export function construirCabecalhos(linha: Celula[], largura: number): string[] {
  const usados = new Map<string, number>()
  const out: string[] = []
  for (let i = 0; i < largura; i++) {
    let nome = vazio(linha[i]) ? `Coluna ${i + 1}` : String(linha[i]).replace(/\s+/g, ' ').trim()
    const k = nome.toLowerCase()
    const n = (usados.get(k) ?? 0) + 1
    usados.set(k, n)
    if (n > 1) nome = `${nome} (${n})`
    out.push(nome)
  }
  return out
}

/** Linhas de dados: ignora vazias, cabeçalhos repetidos (quebra de página) e totais/rodapé. */
export function extrairLinhasDados(linhas: Celula[][], linhaCabecalho: number) {
  const cabecalho = linhas[linhaCabecalho] ?? []
  const cab = cabecalho.map(normalizarTexto).join('|')
  const largura = Math.max(2, cabecalho.filter((c) => !vazio(c)).length)
  const dados: Celula[][] = []
  const totais: Celula[][] = []
  let ignoradas = 0
  for (let i = linhaCabecalho + 1; i < linhas.length; i++) {
    const l = linhas[i]
    if (linhaVazia(l)) continue
    const preenchidas = l.filter((c) => !vazio(c)).length
    // linha de total/rodapé: tem "Total..." e é esparsa (uma linha de dados com um produto chamado
    // "Total..." continua sendo dado, porque vem com as colunas preenchidas)
    if (ehLinhaDeTotal(l) && preenchidas <= Math.ceil(largura * 0.6)) {
      totais.push(l)
      ignoradas++
      continue
    }
    if (l.map(normalizarTexto).join('|') === cab || preenchidas < 2) {
      ignoradas++
      continue
    }
    dados.push(l)
  }
  return { dados, ignoradas, totais }
}

/* ------------------------------------------------------------------ */
/* 2. Perfil de colunas + inferência de papéis                         */
/* ------------------------------------------------------------------ */

const RE_LOTE_VALIDADE = /^(.*?\S)\s*(?:[-–—|;/]|\s)\s*\(?((?:\d{1,2}[/.-])?\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2})\)?\s*$/

export interface PerfilColuna {
  nome: string
  norm: string
  preenchidas: number
  numericas: number
  inteiras: number
  datas: number
  loteValidade: number
  distintos: number
  tamanhoMedio: number
}

export function perfilarColunas(cabecalhos: string[], dados: Celula[][], decimal: ',' | '.'): PerfilColuna[] {
  const amostra = dados.slice(0, 300)
  return cabecalhos.map((nome, c) => {
    // marcadores como "-", "n/d", "s/n" não contam contra a coluna ser numérica
    const valores = amostra.map((l) => l[c]).filter((v) => !vazio(v) && !(typeof v === 'string' && MARCADOR_VAZIO.test(v.trim())))
    let numericas = 0
    let inteiras = 0
    let datas = 0
    let lv = 0
    let tam = 0
    for (const v of valores) {
      const n = parseNumero(v, decimal)
      if (n !== null) {
        numericas++
        if (Number.isInteger(n)) inteiras++
      }
      if (ehData(v)) datas++
      if (typeof v === 'string' && RE_LOTE_VALIDADE.test(v)) lv++
      tam += String(v).length
    }
    return {
      nome,
      norm: normalizarTexto(nome),
      preenchidas: valores.length,
      numericas,
      inteiras,
      datas,
      loteValidade: lv,
      distintos: new Set(valores.map(String)).size,
      tamanhoMedio: valores.length ? tam / valores.length : 0,
    }
  })
}

const razao = (a: number, b: number) => (b ? a / b : 0)

export function inferirEstrutura(linhas: Celula[][], linhaForcada?: number): EstruturaDetectada {
  const avisos: string[] = []
  const linhaCabecalho = linhaForcada ?? detectarLinhaCabecalho(linhas)
  const largura = Math.max(0, ...linhas.slice(linhaCabecalho, linhaCabecalho + 200).map((l) => l?.length ?? 0))
  const cabecalhos = construirCabecalhos(linhas[linhaCabecalho] ?? [], largura)
  const { dados } = extrairLinhasDados(linhas, linhaCabecalho)
  const separadorDecimal = detectarSeparadorDecimal(dados.slice(0, 300).flat())
  const perfis = perfilarColunas(cabecalhos, dados, separadorDecimal)

  const papeis: Record<string, PapelColuna> = {}
  const livre = (p: PerfilColuna) => !papeis[p.nome]
  const comDados = perfis.filter((p) => p.preenchidas > 0)
  const ehNum = (p: PerfilColuna) => razao(p.numericas, p.preenchidas) >= 0.8 && razao(p.datas, p.preenchidas) < 0.5

  const escolher = (
    candidatos: PerfilColuna[],
    pontuar: (p: PerfilColuna) => number,
  ): PerfilColuna | undefined => {
    let melhor: PerfilColuna | undefined
    let ms = 0
    for (const p of candidatos) {
      const s = pontuar(p)
      if (s > ms) {
        ms = s
        melhor = p
      }
    }
    return melhor
  }

  // Lote + Validade combinados
  const lv = escolher(comDados.filter(livre), (p) => {
    const temLote = / lote /.test(` ${p.norm} `)
    const temVal = /\b(validade|vencimento|venc|val)\b/.test(p.norm)
    if (temLote && temVal) return 10
    if (razao(p.loteValidade, p.preenchidas) >= 0.6 && !ehNum(p) && razao(p.datas, p.preenchidas) < 0.5) return 5
    return 0
  })

  // Lote e validade separados (têm prioridade sobre o combinado quando existem)
  const lote = escolher(comDados.filter((p) => livre(p) && p !== lv), (p) => pontuarSinonimo(p.norm, SINONIMOS.lote))
  if (lote) papeis[lote.nome] = 'lote'
  const validade = escolher(comDados.filter((p) => livre(p) && p !== lv), (p) =>
    /lote/.test(p.norm) ? 0 : pontuarSinonimo(p.norm, SINONIMOS.validade),
  )
  if (validade) papeis[validade.nome] = 'validade'
  if (lv && !(lote && validade)) papeis[lv.nome] = 'loteValidade'

  // Quantidade: coluna numérica com melhor sinônimo, evitando estoque/valor/etc.
  const numericas = comDados.filter((p) => livre(p) && ehNum(p))
  const penalidade = (p: PerfilColuna) => (NAO_QUANTIDADE.some((t) => ` ${p.norm} `.includes(` ${t}`)) ? 0.2 : 1)
  let qtd = escolher(numericas, (p) => pontuarSinonimo(p.norm, SINONIMOS.quantidade) * penalidade(p))
  if (!qtd) {
    // fallback: coluna numérica mais à direita que não pareça código/ID
    qtd = [...numericas]
      .reverse()
      .find((p) => penalidade(p) === 1 && pontuarSinonimo(p.norm, SINONIMOS.codigo) === 0)
    qtd ??= numericas[numericas.length - 1]
    if (qtd) avisos.push(`Quantidade inferida pela amostragem de valores: "${qtd.nome}". Confira em "Ajustar colunas".`)
  }
  if (qtd) papeis[qtd.nome] = 'quantidade'
  else avisos.push('Nenhuma coluna numérica de quantidade foi encontrada. Selecione-a em "Ajustar colunas".')

  // Código
  const cod = escolher(comDados.filter(livre), (p) => {
    const s = pontuarSinonimo(p.norm, SINONIMOS.codigo)
    // "Código" muito longo (texto descritivo) provavelmente não é código
    return p.tamanhoMedio > 30 ? s * 0.3 : s
  })
  if (cod) papeis[cod.nome] = 'codigo'

  // Nome / Medicamento
  let nome = escolher(comDados.filter((p) => livre(p) && !ehNum(p)), (p) => {
    const s = pontuarSinonimo(p.norm, SINONIMOS.nome)
    // "Nome do usuário", "Nome do paciente" => dimensão, não medicamento
    const dim = pontuarSinonimo(p.norm, SINONIMOS.dimensao)
    return dim > s ? 0 : s
  })
  if (!nome) {
    nome = escolher(comDados.filter((p) => livre(p) && !ehNum(p) && razao(p.datas, p.preenchidas) < 0.5), (p) =>
      p.tamanhoMedio * razao(p.distintos, p.preenchidas),
    )
    if (nome) avisos.push(`Nome/Medicamento inferido pela amostragem: "${nome.nome}".`)
  }
  if (nome) papeis[nome.nome] = 'nome'

  // Dimensões: sinônimos conhecidos ou textos de baixa cardinalidade
  const dimensoes: string[] = []
  const extras: string[] = []
  const totalDados = Math.max(1, Math.min(dados.length, 300))
  for (const p of perfis) {
    if (!livre(p)) continue
    if (p.preenchidas === 0) {
      papeis[p.nome] = 'ignorar'
      continue
    }
    const sin = pontuarSinonimo(p.norm, SINONIMOS.dimensao)
    const baixaCard = !ehNum(p) && p.distintos <= Math.max(30, totalDados * 0.3) && p.tamanhoMedio < 60
    if (sin > 0 && !ehNum(p)) {
      papeis[p.nome] = 'dimensao'
      dimensoes.push(p.nome)
    } else if (baixaCard && p.distintos > 1 && p.distintos < p.preenchidas) {
      papeis[p.nome] = 'dimensao'
      dimensoes.push(p.nome)
    } else {
      papeis[p.nome] = 'ignorar'
      extras.push(p.nome)
    }
  }

  const colunasNumericas = perfis
    .filter((p) => p.preenchidas > 0 && ehNum(p) && (papeis[p.nome] === 'ignorar'))
    .map((p) => p.nome)

  const mapping: SchemaMapping = {
    codigo: cod?.nome,
    nome: nome?.nome,
    quantidade: qtd?.nome ?? '',
    lote: lote?.nome,
    validade: validade?.nome,
    loteValidade: lv && papeis[lv.nome] === 'loteValidade' ? lv.nome : undefined,
    dimensoesAgrupaveis: dimensoes,
    colunasExtras: extras,
  }

  let confianca = 0
  if (mapping.quantidade) confianca += 0.4
  if (mapping.nome) confianca += 0.3
  if (mapping.codigo) confianca += 0.1
  if (mapping.lote || mapping.loteValidade) confianca += 0.1
  if (mapping.validade || mapping.loteValidade) confianca += 0.1
  if (avisos.length) confianca -= 0.1 * avisos.length

  if (dados.length === 0) avisos.push('Nenhuma linha de dados encontrada abaixo do cabeçalho.')

  return {
    linhaCabecalho,
    cabecalhos,
    papeis,
    numericas: colunasNumericas,
    mapping,
    confianca: Math.max(0, Math.min(1, confianca)),
    avisos,
    separadorDecimal,
  }
}

/* ------------------------------------------------------------------ */
/* 3. Mapping <-> papéis (para o diálogo de ajuste manual)             */
/* ------------------------------------------------------------------ */

export function papeisDoMapping(cabecalhos: string[], m: SchemaMapping): Record<string, PapelColuna> {
  const out: Record<string, PapelColuna> = {}
  for (const c of cabecalhos) out[c] = 'ignorar'
  for (const c of m.dimensoesAgrupaveis) out[c] = 'dimensao'
  if (m.codigo) out[m.codigo] = 'codigo'
  if (m.nome) out[m.nome] = 'nome'
  if (m.lote) out[m.lote] = 'lote'
  if (m.validade) out[m.validade] = 'validade'
  if (m.loteValidade) out[m.loteValidade] = 'loteValidade'
  if (m.quantidade) out[m.quantidade] = 'quantidade'
  return out
}

export function mappingDosPapeis(cabecalhos: string[], papeis: Record<string, PapelColuna>): SchemaMapping {
  const m: SchemaMapping = { quantidade: '', dimensoesAgrupaveis: [], colunasExtras: [] }
  for (const c of cabecalhos) {
    const p = papeis[c] ?? 'ignorar'
    switch (p) {
      case 'dimensao':
        m.dimensoesAgrupaveis.push(c)
        break
      case 'ignorar':
        m.colunasExtras.push(c)
        break
      default:
        // papéis únicos: o primeiro vence
        if (!m[p]) m[p] = c
        else m.colunasExtras.push(c)
    }
  }
  return m
}

/**
 * Nomes equivalentes de dimensões entre relatórios diferentes. Só casa o nome inteiro
 * (sem acento/maiúsculas), para não juntar colunas que apenas se parecem.
 */
export const DIMENSOES_EQUIVALENTES: Record<string, readonly string[]> = {
  'Unidade de Saúde': ['unidade de saude', 'unidade saude', 'unidade', 'ubs', 'estabelecimento', 'posto', 'posto de saude'],
  Data: ['data', 'data saida', 'data da saida', 'data de saida', 'dt saida', 'data movimento', 'data do movimento', 'data dispensacao'],
  Setor: ['setor', 'departamento', 'setor destino'],
  'Usuário': ['usuario', 'operador', 'responsavel', 'usuario responsavel'],
  Tipo: ['tipo', 'tipo de saida', 'tipo saida', 'tipo movimento', 'tipo de movimento'],
  'Apresentação': ['apresentacao', 'forma farmaceutica', 'forma'],
  'Farmácia': ['farmacia', 'farmacia dispensadora'],
}

const INDICE_EQUIVALENTES = new Map(
  Object.entries(DIMENSOES_EQUIVALENTES).flatMap(([canon, termos]) => termos.map((t) => [t, canon] as const)),
)

/** Nome canônico de uma dimensão ("Unidade" e "UBS" => "Unidade de Saúde"); sem equivalente, o próprio nome. */
export function canonicoDimensao(cabecalho: string): string {
  return INDICE_EQUIVALENTES.get(normalizarTexto(cabecalho)) ?? cabecalho
}

/**
 * Colunas numéricas que não fazem sentido somar: preço/valor unitário, médias, percentuais,
 * idade, dias… Elas continuam nos dados, só não viram "Σ" nos totais secundários.
 */
const NAO_SOMAVEL = /\b(unit|unitario|unid|preco|media|medio|percentual|perc|idade|dias|ano|mes|cmm|minimo|maximo)\b|%/

export function ehSomavel(cabecalho: string): boolean {
  return !NAO_SOMAVEL.test(normalizarTexto(cabecalho)) && !cabecalho.includes('%')
}

export { RE_LOTE_VALIDADE }
