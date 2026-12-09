import * as XLSX from 'xlsx'
import { normalizarCelula } from './normalize'
import type { Celula, PlanilhaBruta } from './types'

/** Decodifica bytes de CSV: UTF-8 (com ou sem BOM) e, se inválido, Windows-1252 (Excel BR). */
export function decodificarTexto(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let txt: string
  try {
    txt = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    txt = new TextDecoder('windows-1252').decode(bytes)
  }
  return txt.replace(/^﻿/, '')
}

/** Detecta o separador de CSV (; , tab |) pela consistência de ocorrências fora de aspas. */
export function detectarSeparadorCsv(texto: string): string {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 30)
  const candidatos = [';', ',', '\t', '|']
  let melhor = ','
  let melhorScore = -1
  for (const sep of candidatos) {
    const contagens = linhas.map((l) => {
      let n = 0
      let aspas = false
      for (const ch of l) {
        if (ch === '"') aspas = !aspas
        else if (ch === sep && !aspas) n++
      }
      return n
    })
    const freq = new Map<number, number>()
    for (const c of contagens) if (c > 0) freq.set(c, (freq.get(c) ?? 0) + 1)
    let moda = 0
    let vezes = 0
    for (const [c, v] of freq) if (v > vezes || (v === vezes && c > moda)) [moda, vezes] = [c, v]
    const score = vezes * 100 + moda
    if (vezes > 0 && score > melhorScore) {
      melhorScore = score
      melhor = sep
    }
  }
  return melhor
}

const ehCsv = (nome: string) => /\.(csv|txt|tsv)$/i.test(nome)

function folhaParaLinhas(ws: XLSX.WorkSheet): Celula[][] {
  const linhas = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true })
  return linhas.map((l) => (l ?? []).map(normalizarCelula))
}

/** Lê .xlsx / .xls / .csv e devolve as abas como matrizes de células normalizadas. */
export function lerPlanilha(buf: ArrayBuffer, nomeArquivo: string): PlanilhaBruta[] {
  let wb: XLSX.WorkBook
  if (ehCsv(nomeArquivo)) {
    const texto = decodificarTexto(buf)
    // raw: true => não deixa o SheetJS interpretar "1.234,56" ou datas no formato americano
    wb = XLSX.read(texto, { type: 'string', FS: detectarSeparadorCsv(texto), raw: true, dense: true })
  } else {
    wb = XLSX.read(buf, { type: 'array', cellDates: true, dense: true })
  }
  return wb.SheetNames.map((nome) => ({ nome, linhas: folhaParaLinhas(wb.Sheets[nome]) }))
}
