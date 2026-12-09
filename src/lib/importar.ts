import { adaptarLinhas } from './adapt'
import { inferirEstrutura } from './inference'
import { carregarMapping } from './mappingStore'
import type { FonteImportada, PlanilhaBruta, SchemaMapping } from './types'

export const TAMANHO_MAXIMO_MB = 100
const TEMPO_LIMITE_MS = 60_000

/**
 * Lê o arquivo num Web Worker isolado: não trava a UI e, se um arquivo malformado explorar
 * alguma falha do leitor de planilhas, o efeito fica preso no worker, que é descartado em
 * seguida (ou após o tempo limite). Não há fallback para a thread principal de propósito.
 */
export async function lerArquivo(file: File): Promise<PlanilhaBruta[]> {
  if (file.size > TAMANHO_MAXIMO_MB * 1024 * 1024)
    throw new Error(`Arquivo maior que ${TAMANHO_MAXIMO_MB} MB.`)
  if (!/\.(xlsx|xls|csv|txt|tsv)$/i.test(file.name)) throw new Error('Formato não suportado (use .xlsx, .xls ou .csv).')
  if (typeof Worker === 'undefined') throw new Error('Este navegador não suporta Web Workers.')
  const buf = await file.arrayBuffer()
  return new Promise<PlanilhaBruta[]>((resolve, reject) => {
    const w = new Worker(new URL('../workers/parse.worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => {
      w.terminate()
      reject(new Error('Tempo limite excedido ao ler o arquivo.'))
    }, TEMPO_LIMITE_MS)
    const fim = () => {
      clearTimeout(timer)
      w.terminate()
    }
    w.onmessage = (e) => {
      fim()
      if (e.data?.ok) resolve(e.data.planilhas)
      else reject(new Error(e.data?.erro ?? 'Falha ao ler o arquivo.'))
    }
    w.onerror = (e) => {
      fim()
      reject(new Error(e.message || 'Falha ao ler o arquivo.'))
    }
    w.postMessage({ buf, nome: file.name }, [buf])
  })
}

let seq = 0

/** Escolhe a aba com melhor estrutura detectada (ou a indicada) e adapta os registros. */
export function montarFonte(arquivo: string, planilhas: PlanilhaBruta[], abaPreferida?: string, id?: string): FonteImportada {
  const candidatas = planilhas.filter((p) => p.linhas.some((l) => l.some((c) => c !== null)))
  if (!candidatas.length) throw new Error(`"${arquivo}" não tem dados.`)
  let aba = candidatas.find((p) => p.nome === abaPreferida)
  let estrutura = aba ? inferirEstrutura(aba.linhas) : undefined
  if (!aba || !estrutura) {
    const avaliadas = candidatas.map((p) => ({ p, e: inferirEstrutura(p.linhas) }))
    avaliadas.sort((a, b) => b.e.confianca - a.e.confianca)
    aba = avaliadas[0].p
    estrutura = avaliadas[0].e
  }
  const salvo = carregarMapping(estrutura.cabecalhos)
  const mapping: SchemaMapping = salvo ?? estrutura.mapping
  const fonteId = id ?? `f${++seq}`
  const adaptado = adaptarLinhas(aba.linhas, estrutura, mapping, { fonteId, arquivo })
  return {
    id: fonteId,
    arquivo,
    aba: aba.nome,
    abas: candidatas.map((p) => p.nome),
    estrutura: { ...estrutura, mapping },
    mappingSalvo: !!salvo,
    ...adaptado,
  }
}

/** Reaplica um mapeamento (ajuste manual) sobre as linhas brutas já lidas. */
export function reaplicarMapping(fonte: FonteImportada, planilhas: PlanilhaBruta[], mapping: SchemaMapping): FonteImportada {
  const aba = planilhas.find((p) => p.nome === fonte.aba)!
  const adaptado = adaptarLinhas(aba.linhas, fonte.estrutura, mapping, {
    fonteId: fonte.id,
    arquivo: fonte.arquivo,
  })
  return { ...fonte, estrutura: { ...fonte.estrutura, mapping }, ...adaptado }
}

/** Refaz a inferência forçando outra linha de cabeçalho (ajuste manual). */
export function redetectarComCabecalho(fonte: FonteImportada, planilhas: PlanilhaBruta[], linhaCabecalho: number): FonteImportada {
  const aba = planilhas.find((p) => p.nome === fonte.aba)!
  const estrutura = inferirEstrutura(aba.linhas, linhaCabecalho)
  const adaptado = adaptarLinhas(aba.linhas, estrutura, estrutura.mapping, {
    fonteId: fonte.id,
    arquivo: fonte.arquivo,
  })
  return { ...fonte, estrutura, mappingSalvo: false, ...adaptado }
}
