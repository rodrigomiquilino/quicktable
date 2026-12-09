export type PapelColuna =
  | 'codigo'
  | 'nome'
  | 'quantidade'
  | 'lote'
  | 'validade'
  | 'loteValidade'
  | 'dimensao'
  | 'ignorar'

export interface SchemaMapping {
  codigo?: string
  nome?: string
  quantidade: string
  lote?: string
  validade?: string
  loteValidade?: string
  dimensoesAgrupaveis: string[]
  colunasExtras: string[]
}

export interface RegistroAdaptado {
  id: string
  codigo: string
  nome: string
  quantidade: number
  lote: string
  validade: string
  campos: Record<string, string | number | null>
  raw: Record<string, unknown>
}

export interface LinhaAgrupadaDinamica {
  groupKey: string
  isAgrupada: true
  chavesAgrupamento: string[]
  valoresAgrupamento: Record<string, string>
  quantidadeTotal: number
  totalMovimentos: number
  lotesResumo: string[]
  validadesResumo: string[]
  totaisSecundarios: Record<string, number>
  subRows: RegistroAdaptado[]
}

export type LinhaTabela = LinhaAgrupadaDinamica | RegistroAdaptado

export const isAgrupada = (l: LinhaTabela): l is LinhaAgrupadaDinamica =>
  (l as LinhaAgrupadaDinamica).isAgrupada === true

/** Célula já normalizada vinda do parser (datas viram texto dd/mm/aaaa). */
export type Celula = string | number | null

export interface PlanilhaBruta {
  nome: string
  linhas: Celula[][]
}

/** Resultado da inferência sobre uma planilha. */
export interface EstruturaDetectada {
  linhaCabecalho: number
  cabecalhos: string[]
  /** Papel inferido para cada cabeçalho. */
  papeis: Record<string, PapelColuna>
  /** Colunas que parecem numéricas (para totais secundários). */
  numericas: string[]
  mapping: SchemaMapping
  /** 0..1 — quão confiante o motor está na detecção. */
  confianca: number
  avisos: string[]
  separadorDecimal: ',' | '.'
}

/** Um arquivo importado e já adaptado. */
export interface FonteImportada {
  id: string
  arquivo: string
  aba: string
  abas: string[]
  estrutura: EstruturaDetectada
  /** true quando o mapeamento veio do localStorage (assinatura de cabeçalho já vista). */
  mappingSalvo: boolean
  registros: RegistroAdaptado[]
  linhasIgnoradas: number
  quantidadesInvalidas: number
  conferencia?: { informado: number; calculado: number; confere: boolean }
}

/** Chaves especiais de agrupamento (as demais são nomes de colunas-dimensão). */
export const CHAVE = {
  codigo: '__codigo',
  nome: '__nome',
  lote: '__lote',
  validade: '__validade',
  arquivo: '__arquivo',
} as const

export const ROTULO_CHAVE: Record<string, string> = {
  [CHAVE.codigo]: 'Código',
  [CHAVE.nome]: 'Nome / Medicamento',
  [CHAVE.lote]: 'Lote',
  [CHAVE.validade]: 'Validade',
  [CHAVE.arquivo]: 'Arquivo',
}

export const rotuloChave = (k: string) => ROTULO_CHAVE[k] ?? k
