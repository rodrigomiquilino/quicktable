import * as XLSX from 'xlsx'
import { rotuloChave, isAgrupada, type LinhaTabela, type RegistroAdaptado } from './types'
import { valorChave } from './consolidate'

export type Valor = string | number
export interface DadosExportacao {
  cabecalhos: string[]
  linhas: Valor[][]
}

export interface ConfigVisao {
  modo: 'agrupado' | 'detalhado'
  chaves: string[]
  dimensoes: string[]
  numericas: string[]
  temCodigo: boolean
  temLote: boolean
  temValidade: boolean
}

/** Monta a tabela exportável a partir das linhas da visão atual (já filtradas e ordenadas). */
export function montarExportacao(linhas: LinhaTabela[], cfg: ConfigVisao, compacto = false): DadosExportacao {
  if (cfg.modo === 'agrupado') {
    const cab = [...cfg.chaves.map(rotuloChave), 'Quantidade total', 'Movimentos']
    if (!compacto && cfg.temLote) cab.push('Lotes')
    if (!compacto && cfg.temValidade) cab.push('Validades')
    if (!compacto) cab.push(...cfg.numericas.map((c) => `Total ${c}`))
    const out = linhas.filter(isAgrupada).map((g) => {
      const l: Valor[] = [...cfg.chaves.map((k) => g.valoresAgrupamento[k]), g.quantidadeTotal, g.totalMovimentos]
      if (!compacto && cfg.temLote) l.push(g.lotesResumo.join(', '))
      if (!compacto && cfg.temValidade) l.push(g.validadesResumo.join(', '))
      if (!compacto) l.push(...cfg.numericas.map((c) => g.totaisSecundarios[c] ?? 0))
      return l
    })
    return { cabecalhos: cab, linhas: out }
  }
  const regs = linhas.filter((l): l is RegistroAdaptado => !isAgrupada(l))
  const dims = compacto ? [] : cfg.dimensoes
  const cab = [
    ...(cfg.temCodigo ? ['Código'] : []),
    'Nome / Medicamento',
    'Quantidade',
    ...(cfg.temLote ? ['Lote'] : []),
    ...(cfg.temValidade ? ['Validade'] : []),
    ...dims.map(rotuloChave),
  ]
  const out = regs.map((r) => [
    ...(cfg.temCodigo ? [r.codigo] : []),
    r.nome,
    r.quantidade,
    ...(cfg.temLote ? [r.lote] : []),
    ...(cfg.temValidade ? [r.validade] : []),
    ...dims.map((d) => valorChave(r, d)),
  ])
  return { cabecalhos: cab, linhas: out }
}

const escaparCsv = (v: Valor, sep: string) => {
  const s = typeof v === 'number' ? String(v).replace('.', ',') : v
  return /["\r\n]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV UTF-8 com BOM, separador ";" e decimal "," — abre corretamente no Excel em português. */
export function gerarCsv(d: DadosExportacao, sep = ';'): string {
  const linhas = [d.cabecalhos, ...d.linhas].map((l) => l.map((v) => escaparCsv(v, sep)).join(sep))
  return '﻿' + linhas.join('\r\n')
}

export function gerarXlsx(d: DadosExportacao, nomeAba = 'Consolidado'): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet([d.cabecalhos, ...d.linhas])
  ws['!cols'] = d.cabecalhos.map((c, i) => ({
    wch: Math.min(60, Math.max(c.length, ...d.linhas.slice(0, 500).map((l) => String(l[i] ?? '').length)) + 2),
  }))
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: d.linhas.length, c: d.cabecalhos.length - 1 } }) }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, nomeAba.slice(0, 31))
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function baixar(d: DadosExportacao, formato: 'xlsx' | 'csv', nomeBase: string) {
  const nome = `${nomeBase}.${formato}`
  if (formato === 'csv') baixarBlob(new Blob([gerarCsv(d)], { type: 'text/csv;charset=utf-8' }), nome)
  else
    baixarBlob(
      new Blob([gerarXlsx(d)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      nome,
    )
}

export const nomeArquivoExportacao = (modo: string) => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `consolidado-${modo}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** Coluna exportável (independe da TanStack Table, para facilitar testes). */
export interface ColunaExport {
  rotulo: string
  essencial?: boolean
  valor: (linha: number) => unknown
}

/** Monta a exportação a partir das colunas visíveis na tela, na ordem em que aparecem. */
export function exportarColunas(colunas: ColunaExport[], nLinhas: number, compacto = false): DadosExportacao {
  const todas = colunas.filter((c) => c.rotulo)
  const essenciais = todas.filter((c) => c.essencial)
  // se o usuário ocultou todas as essenciais, o modo compacto usa o que estiver visível
  const cols = compacto && essenciais.length ? essenciais : todas
  const norm = (v: unknown): Valor => {
    if (typeof v === 'number') return v
    if (Array.isArray(v)) return v.join(', ')
    return v === null || v === undefined ? '' : String(v)
  }
  return {
    cabecalhos: cols.map((c) => c.rotulo),
    linhas: Array.from({ length: nLinhas }, (_, i) => cols.map((c) => norm(c.valor(i)))),
  }
}
