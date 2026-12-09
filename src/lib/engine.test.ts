import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { detectarSeparadorDecimal, parseNumero } from './normalize'
import { canonicoDimensao, detectarLinhaCabecalho, ehSomavel, inferirEstrutura, mappingDosPapeis, papeisDoMapping } from './inference'
import { adaptarLinhas, separarLoteValidade } from './adapt'
import { assinaturaCabecalho } from './mappingStore'
import { consolidar, filtrarRegistros } from './consolidate'
import { decodificarTexto, detectarSeparadorCsv, lerPlanilha } from './parse'
import { codificarPayload, decodificarPayload, lerParametrosHash, montarUrlExport, avaliarTamanho } from './qr'
import { gerarCsv, montarExportacao } from './exporters'
import { CHAVE, type Celula } from './types'

const exemplo = (f: string) => {
  const b = fs.readFileSync(path.resolve(import.meta.dirname, '../../public/exemplos', f))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

describe('parseNumero', () => {
  it.each([
    ['1.234,56', ',', 1234.56],
    ['1.234', ',', 1234],
    ['12,5', ',', 12.5],
    ['1,234.56', '.', 1234.56],
    ['12.5', '.', 12.5],
    ['R$ 10,00', ',', 10],
    ['(12)', ',', -12],
    ['-3', ',', -3],
    ['15 UN', ',', 15],
    ['1.234.567', ',', 1234567],
  ] as const)('%s (%s) => %d', (v, dec, esperado) => {
    expect(parseNumero(v, dec)).toBe(esperado)
  })
  it('rejeita textos', () => {
    expect(parseNumero('DIPIRONA', ',')).toBeNull()
    expect(parseNumero('31/12/2026', ',')).toBeNull()
    expect(parseNumero('', ',')).toBeNull()
  })
  it('detecta separador decimal', () => {
    expect(detectarSeparadorDecimal(['1.234,56', '10', '3,5'])).toBe(',')
    expect(detectarSeparadorDecimal(['1,234.56', '3.5'])).toBe('.')
    expect(detectarSeparadorDecimal(['10', '20'])).toBe(',')
  })
})

describe('lote / validade', () => {
  it.each([
    ['AB123 - 31/12/2026', 'AB123', '31/12/2026'],
    ['AB-123 - 12/2026', 'AB-123', '12/2026'],
    ['XY99 / 01/02/27', 'XY99', '01/02/2027'],
    ['L77 (2027-05-31)', 'L77', '31/05/2027'],
    ['Lote: K12 Val: 30/06/2028', 'K12', '30/06/2028'],
    ['SEMDATA', 'SEMDATA', ''],
  ])('%s', (v, lote, validade) => {
    expect(separarLoteValidade(v)).toEqual({ lote, validade })
  })
})

describe('detecção de cabeçalho', () => {
  const linhas: Celula[][] = [
    ['Relatório de Saídas'],
    ['Período: 01/11/2026 a 30/11/2026'],
    [null],
    ['Código', 'Medicamento', 'Setor', 'Quantidade'],
    ['1', 'DIPIRONA', 'Farmácia', 10],
    ['2', 'PARACETAMOL', 'Farmácia', 5],
    ['Total', null, null, 15],
  ]
  it('ignora título e metadados', () => {
    expect(detectarLinhaCabecalho(linhas)).toBe(3)
  })
  it('mapeia papéis e ignora a linha de total', () => {
    const e = inferirEstrutura(linhas)
    expect(e.mapping).toMatchObject({ codigo: 'Código', nome: 'Medicamento', quantidade: 'Quantidade' })
    expect(e.mapping.dimensoesAgrupaveis).toContain('Setor')
    const { registros } = adaptarLinhas(linhas, e, e.mapping, { fonteId: 't', arquivo: 'a' })
    expect(registros.map((r) => r.quantidade)).toEqual([10, 5])
  })
  it('prioriza "Dispensado" sobre outras colunas numéricas', () => {
    const e = inferirEstrutura([
      ['Produto', 'Estoque', 'Solicitado', 'Dispensado', 'Valor'],
      ['A', 100, 12, 10, 3.5],
      ['B', 50, 8, 8, 1.2],
    ])
    expect(e.mapping.quantidade).toBe('Dispensado')
    expect(e.numericas).toEqual(expect.arrayContaining(['Estoque', 'Solicitado', 'Valor']))
  })
  it('"Nome do usuário" não vira medicamento', () => {
    const e = inferirEstrutura([
      ['Nome do Usuário', 'Descrição', 'Qtd'],
      ['ana', 'DIPIRONA 500MG', 1],
      ['bia', 'AMOXICILINA 500MG', 2],
    ])
    expect(e.mapping.nome).toBe('Descrição')
    expect(e.mapping.dimensoesAgrupaveis).toContain('Nome do Usuário')
  })
  it('ida e volta papéis <-> mapping', () => {
    const e = inferirEstrutura(linhas)
    const p = papeisDoMapping(e.cabecalhos, e.mapping)
    expect(mappingDosPapeis(e.cabecalhos, p)).toMatchObject({
      codigo: 'Código',
      nome: 'Medicamento',
      quantidade: 'Quantidade',
      dimensoesAgrupaveis: ['Setor'],
    })
  })
})

describe('consolidação', () => {
  const linhas: Celula[][] = [
    ['Código', 'Medicamento', 'Setor', 'Lote', 'Validade', 'Qtd', 'Valor'],
    ['1', 'DIPIRONA', 'A', 'L1', '31/12/2027', 10, 1],
    ['1', 'DIPIRONA', 'B', 'L2', '31/01/2027', 5, 2],
    ['2', 'PARACETAMOL', 'A', 'L3', '31/03/2027', 0.1, 0.5],
    ['2', 'PARACETAMOL', 'A', 'L3', '31/03/2027', 0.2, 0.5],
  ]
  const e = inferirEstrutura(linhas)
  const { registros } = adaptarLinhas(linhas, e, e.mapping, { fonteId: 't', arquivo: 'a' })

  it('soma por código + nome', () => {
    const g = consolidar(registros, [CHAVE.codigo, CHAVE.nome], e.numericas)
    expect(g).toHaveLength(2)
    expect(g[0]).toMatchObject({ quantidadeTotal: 15, totalMovimentos: 2, lotesResumo: ['L1', 'L2'] })
    expect(g[0].validadesResumo).toEqual(['31/01/2027', '31/12/2027'])
    expect(g[0].totaisSecundarios.Valor).toBe(3)
    expect(g[1].quantidadeTotal).toBe(0.3)
    expect(g[0].subRows).toHaveLength(2)
  })
  it('respeita filtros de dimensão antes da soma', () => {
    const f = filtrarRegistros(registros, { Setor: ['A'] })
    const g = consolidar(f, [CHAVE.nome])
    expect(g.find((x) => x.valoresAgrupamento[CHAVE.nome] === 'DIPIRONA')?.quantidadeTotal).toBe(10)
  })
  it('agrupa por dimensão arbitrária', () => {
    const g = consolidar(registros, ['Setor'])
    expect(Object.fromEntries(g.map((x) => [x.valoresAgrupamento.Setor, x.quantidadeTotal]))).toEqual({ A: 10.3, B: 5 })
  })
})

describe('CSV', () => {
  it('detecta separador', () => {
    expect(detectarSeparadorCsv('a;b;c\n1;2;3\n4;"5;5";6')).toBe(';')
    expect(detectarSeparadorCsv('a,b,c\n1,2,3')).toBe(',')
    expect(detectarSeparadorCsv('a\tb\n1\t2')).toBe('\t')
  })
  it('decodifica Windows-1252', () => {
    expect(decodificarTexto(new Uint8Array([0x53, 0x61, 0xed, 0x64, 0x61]))).toBe('Saída')
    expect(decodificarTexto(new TextEncoder().encode('﻿Saída'))).toBe('Saída')
  })
  it('gera CSV com BOM, ";" e decimal ","', () => {
    const csv = gerarCsv({ cabecalhos: ['Nome', 'Qtd'], linhas: [['A; B', 1.5]] })
    expect(csv).toBe('﻿Nome;Qtd\r\n"A; B";1,5')
  })
})

describe('arquivos de exemplo', () => {
  it('xlsx com título, Lote - Validade combinado e total no rodapé', () => {
    const [aba] = lerPlanilha(exemplo('saidas-farmacia-nov.xlsx'), 'saidas.xlsx')
    const e = inferirEstrutura(aba.linhas)
    expect(e.linhaCabecalho).toBe(4)
    expect(e.mapping).toMatchObject({ codigo: 'Cód.', nome: 'Medicamento', quantidade: 'Dispensado', loteValidade: 'Lote - Validade' })
    expect(e.mapping.dimensoesAgrupaveis).toEqual(expect.arrayContaining(['Apresentação', 'Unidade de Saúde', 'Setor', 'Usuário']))
    const { registros } = adaptarLinhas(aba.linhas, e, e.mapping, { fonteId: 'x', arquivo: 'x' })
    expect(registros).toHaveLength(60)
    expect(registros[0].lote).toMatch(/^[A-Z]{2}\d{4}$/)
    expect(registros[0].validade).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
    // a linha "TOTAL GERAL" não pode entrar na soma
    const totalRodape = aba.linhas.find((l) => l[1] === 'TOTAL GERAL')![8]
    expect(registros.reduce((s, r) => s + r.quantidade, 0)).toBe(totalRodape)
  })
  it('csv Windows-1252 com ";" e números pt-BR', () => {
    const [aba] = lerPlanilha(exemplo('consumo-almoxarifado-dez.csv'), 'consumo.csv')
    const e = inferirEstrutura(aba.linhas)
    expect(e.linhaCabecalho).toBe(1)
    expect(e.mapping).toMatchObject({ codigo: 'Código do Produto', nome: 'Produto', quantidade: 'Qtde Saída', lote: 'Lote', validade: 'Validade' })
    expect(e.separadorDecimal).toBe(',')
    const { registros } = adaptarLinhas(aba.linhas, e, e.mapping, { fonteId: 'y', arquivo: 'y' })
    expect(registros).toHaveLength(40)
    expect(registros.every((r) => r.quantidade >= 100 && Number.isInteger(r.quantidade))).toBe(true)
    expect(typeof registros[0].campos['Valor Unitário']).toBe('number')
  })
})

describe('QR Code', () => {
  it('codifica, monta URL e decodifica pela rota hash', () => {
    const d = { cabecalhos: ['Nome', 'Qtd'], linhas: [['DIPIRONA + ç', 10]] as (string | number)[][] }
    const url = montarUrlExport('https://x.github.io/repo/', codificarPayload(d, 'arq'), 'csv')
    const hash = url.slice(url.indexOf('#'))
    const p = lerParametrosHash(hash)
    expect(p.f).toBe('csv')
    expect(decodificarPayload(p.d)).toEqual({ v: 1, n: 'arq', c: d.cabecalhos, l: d.linhas })
    expect(avaliarTamanho(url)).toBe('ok')
  })
  it('falha com dados corrompidos', () => {
    expect(() => decodificarPayload('xxxx')).toThrow()
  })
  it('exportação agrupada compacta', () => {
    const e = montarExportacao(
      [{ groupKey: 'a', isAgrupada: true, chavesAgrupamento: [CHAVE.nome], valoresAgrupamento: { [CHAVE.nome]: 'A' }, quantidadeTotal: 3, totalMovimentos: 2, lotesResumo: ['L'], validadesResumo: [], totaisSecundarios: {}, subRows: [] }],
      { modo: 'agrupado', chaves: [CHAVE.nome], dimensoes: [], numericas: [], temCodigo: false, temLote: true, temValidade: false },
      true,
    )
    expect(e).toEqual({ cabecalhos: ['Nome / Medicamento', 'Quantidade total', 'Movimentos'], linhas: [['A', 3, 2]] })
  })
})

describe('exatidão dos dados', () => {
  const base: Celula[][] = [
    ['Produto', 'Setor', 'Qtd'],
    ['A', 'X', 10],
    ['B', 'X', '1.234,5'],
    ['A', 'Y', -2],
  ]
  it('confere a soma com a linha de total do relatório', () => {
    const l = [...base, ['TOTAL GERAL', null, '1.242,5']]
    const e = inferirEstrutura(l)
    const r = adaptarLinhas(l, e, e.mapping, { fonteId: 't', arquivo: 'a' })
    expect(r.conferencia).toEqual({ informado: 1242.5, calculado: 1242.5, confere: true })
  })
  it('acusa divergência com o total do relatório', () => {
    const l = [...base, ['Total', null, 999]]
    const e = inferirEstrutura(l)
    expect(adaptarLinhas(l, e, e.mapping, { fonteId: 't', arquivo: 'a' }).conferencia?.confere).toBe(false)
  })
  it('aceita subtotais quando o total geral bate', () => {
    const l = [...base.slice(0, 3), ['Subtotal', null, 1244.5], base[3], ['Total geral', null, 1242.5]]
    const e = inferirEstrutura(l)
    expect(adaptarLinhas(l, e, e.mapping, { fonteId: 't', arquivo: 'a' }).conferencia?.confere).toBe(true)
  })
  it('produto chamado "Total..." com linha completa continua sendo dado', () => {
    const l = [...base, ['TOTAL PARENTERAL KIT', 'X', 5]]
    const e = inferirEstrutura(l)
    expect(adaptarLinhas(l, e, e.mapping, { fonteId: 't', arquivo: 'a' }).registros).toHaveLength(4)
  })
  it('conta quantidades ilegíveis em vez de escondê-las', () => {
    const l = [...base, ['C', 'X', 'n/d']]
    const e = inferirEstrutura(l)
    expect(adaptarLinhas(l, e, e.mapping, { fonteId: 't', arquivo: 'a' }).quantidadesInvalidas).toBe(1)
  })
  it('soma agrupada = soma detalhada em qualquer agrupamento', () => {
    const [aba] = lerPlanilha(exemplo('saidas-farmacia-nov.xlsx'), 'x.xlsx')
    const e = inferirEstrutura(aba.linhas)
    const { registros, conferencia } = adaptarLinhas(aba.linhas, e, e.mapping, { fonteId: 'x', arquivo: 'x' })
    expect(conferencia?.confere).toBe(true)
    const total = registros.reduce((s, r) => s + r.quantidade, 0)
    for (const chaves of [[CHAVE.nome], ['Setor'], [CHAVE.codigo, CHAVE.lote], ['Unidade de Saúde', 'Usuário']]) {
      const g = consolidar(registros, chaves)
      expect(g.reduce((s, x) => s + x.quantidadeTotal, 0)).toBe(total)
      expect(g.reduce((s, x) => s + x.totalMovimentos, 0)).toBe(registros.length)
    }
  })
  it('a assinatura salva não depende da ordem das colunas', () => {
    expect(assinaturaCabecalho(['A', 'B', 'C'])).toBe(assinaturaCabecalho(['C', 'a', 'B']))
  })
})

describe('dimensões equivalentes entre arquivos', () => {
  it('reconhece nomes equivalentes só pelo nome inteiro', () => {
    expect(canonicoDimensao('Unidade')).toBe('Unidade de Saúde')
    expect(canonicoDimensao('UBS')).toBe('Unidade de Saúde')
    expect(canonicoDimensao('Data Saída')).toBe('Data')
    expect(canonicoDimensao('Unidade de Medida')).toBe('Unidade de Medida')
  })
  it('agrupa os dois exemplos pela mesma "Unidade de Saúde"', () => {
    const regs = (['saidas-farmacia-nov.xlsx', 'consumo-almoxarifado-dez.csv'] as const).flatMap((f) => {
      const [aba] = lerPlanilha(exemplo(f), f)
      const e = inferirEstrutura(aba.linhas)
      return adaptarLinhas(aba.linhas, e, e.mapping, { fonteId: f, arquivo: f }).registros
    })
    const g = consolidar(regs, ['Unidade de Saúde'])
    expect(g.map((x) => x.valoresAgrupamento['Unidade de Saúde']).sort()).toEqual(['Unidade A', 'Unidade B', 'Unidade C'])
    expect(g.reduce((s, x) => s + x.totalMovimentos, 0)).toBe(100)
  })
})

describe('totais secundários', () => {
  it.each([
    ['Valor Unitário', false],
    ['Preço', false],
    ['Custo médio', false],
    ['% atendido', false],
    ['CMM', false],
    ['Valor Total', true],
    ['Solicitado', true],
    ['Estoque', true],
  ])('%s somável? %s', (c, esperado) => {
    expect(ehSomavel(c)).toBe(esperado)
  })
})
