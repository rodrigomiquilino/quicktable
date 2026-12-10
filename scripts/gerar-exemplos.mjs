// Gera as planilhas fictícias usadas nos testes, em src/lib/__fixtures__ (não são publicadas no site).
// Uso: node scripts/gerar-exemplos.mjs
import fs from 'node:fs'
import path from 'node:path'
import * as XLSX from 'xlsx'

const out = path.resolve(import.meta.dirname, '../src/lib/__fixtures__')
fs.mkdirSync(out, { recursive: true })

let s = 42
const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
const pick = (a) => a[Math.floor(rnd() * a.length)]

const meds = [
  ['10234', 'DIPIRONA SÓDICA 500MG', 'COMPRIMIDO'],
  ['10235', 'PARACETAMOL 500MG', 'COMPRIMIDO'],
  ['20011', 'AMOXICILINA 500MG', 'CÁPSULA'],
  ['20450', 'LOSARTANA POTÁSSICA 50MG', 'COMPRIMIDO'],
  ['30120', 'METFORMINA 850MG', 'COMPRIMIDO'],
  ['40007', 'SALBUTAMOL 100MCG/DOSE', 'AEROSSOL'],
  ['50310', 'OMEPRAZOL 20MG', 'CÁPSULA'],
]
const lotes = { 10234: ['DP2301', 'DP2307'], 10235: ['PC9981'], 20011: ['AX5510', 'AX5522'], 20450: ['LS0042'], 30120: ['MT7781', 'MT7790'], 40007: ['SB1100'], 50310: ['OM3321'] }
const validade = { DP2301: '31/03/2027', DP2307: '30/09/2027', PC9981: '28/02/2027', AX5510: '31/01/2027', AX5522: '31/12/2027', LS0042: '30/06/2028', MT7781: '31/10/2027', MT7790: '31/05/2028', SB1100: '31/01/2027', OM3321: '30/11/2027' }
const unidades = ['Unidade A', 'Unidade B', 'Unidade C']
const setores = ['Farmácia Básica', 'Farmácia Básica', 'Pronto Atendimento']
// dados 100% fictícios: nenhum nome de pessoa, unidade ou município real
const usuarios = ['usuario01', 'usuario02', 'usuario03']

// 1) XLSX com título, metadados, "Lote - Validade" combinado e linha de total no rodapé
{
  const linhas = [
    ['SECRETARIA DE SAÚDE (EXEMPLO FICTÍCIO)'],
    ['Relatório de Saídas por Produto'],
    ['Período: 01/11/2026 a 30/11/2026', null, null, 'Emitido em: 01/12/2026'],
    [],
    ['Cód.', 'Medicamento', 'Apresentação', 'Lote - Validade', 'Unidade de Saúde', 'Setor', 'Usuário', 'Solicitado', 'Dispensado', 'Data'],
  ]
  let total = 0
  for (let i = 0; i < 60; i++) {
    const [cod, nome, apr] = pick(meds)
    const lote = pick(lotes[cod])
    const q = 10 * (1 + Math.floor(rnd() * 12))
    const solicitado = q + 10 * Math.floor(rnd() * 3)
    total += q
    linhas.push([Number(cod), nome, apr, `${lote} - ${validade[lote]}`, pick(unidades), pick(setores), pick(usuarios), solicitado, q, new Date(Date.UTC(2026, 10, 1 + Math.floor(rnd() * 29), 12))])
  }
  linhas.push([])
  linhas.push([null, 'TOTAL GERAL', null, null, null, null, null, null, total, null])
  const ws = XLSX.utils.aoa_to_sheet(linhas, { cellDates: true, dateNF: 'dd/mm/yyyy' })
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Saídas')
  XLSX.writeFile(wb, path.join(out, 'saidas-farmacia-nov.xlsx'))
}

// 2) CSV ";" em Windows-1252, colunas renomeadas/reordenadas, números pt-BR e lote/validade separados
{
  const cab = ['Data Saída', 'Unidade', 'Produto', 'Código do Produto', 'Lote', 'Validade', 'Qtde Saída', 'Valor Unitário', 'Tipo']
  const linhas = ['Consumo mensal - Almoxarifado Central;;;;;;;;', cab.join(';')]
  for (let i = 0; i < 40; i++) {
    const [cod, nome] = pick(meds)
    const lote = pick(lotes[cod])
    const q = 100 * (1 + Math.floor(rnd() * 15))
    const qtxt = q.toLocaleString('pt-BR')
    const valor = (0.05 + rnd() * 2).toFixed(2).replace('.', ',')
    linhas.push([`${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}/12/2026`, pick(unidades), nome, cod, lote, validade[lote], qtxt, valor, pick(['Dispensação', 'Transferência'])].join(';'))
  }
  // codifica em Windows-1252 (latin1 cobre os caracteres usados)
  fs.writeFileSync(path.join(out, 'consumo-almoxarifado-dez.csv'), Buffer.from(linhas.join('\r\n'), 'latin1'))
}
console.log('exemplos gerados em', out)
