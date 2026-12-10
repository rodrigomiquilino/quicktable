import type { ReactNode } from 'react'
import type { Column, ColumnDef, FilterFn, RowData } from '@tanstack/react-table'

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** nome da coluna no painel de colunas e na exportação */
    rotulo: string
    /** entra na exportação "só colunas essenciais" */
    essencial?: boolean
  }
}
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { diasParaVencer } from '@/lib/adapt'
import { valorChave } from '@/lib/consolidate'
import { dataParaTempo, formatarNumero, normalizarTexto } from '@/lib/normalize'
import { rotuloChave, type LinhaAgrupadaDinamica, type LinhaTabela, type RegistroAdaptado } from '@/lib/types'

export type Linha = LinhaTabela
type Col = ColumnDef<Linha>

export function CabecalhoOrdenavel({ column, titulo, alinhar }: { column: Column<Linha>; titulo: string; alinhar?: 'right' }) {
  const s = column.getIsSorted()
  const Icone = s === 'asc' ? ArrowUp : s === 'desc' ? ArrowDown : ArrowUpDown
  return (
    <Button
      variant="ghost"
      size="sm"
      className={alinhar === 'right' ? '-mr-3 ml-auto flex' : '-ml-3'}
      onClick={column.getToggleSortingHandler()}
      title="Ordenar"
    >
      {titulo}
      <Icone className={s ? 'opacity-100' : 'opacity-40'} />
    </Button>
  )
}

export function BadgeValidade({ validade }: { validade: string }) {
  if (!validade) return <span className="text-muted-foreground">—</span>
  const dias = diasParaVencer(validade)
  if (dias === null) return <span>{validade}</span>
  if (dias < 0)
    return (
      <Badge variant="destructive" title="Vencido">
        {validade}
      </Badge>
    )
  if (dias <= 90)
    return (
      <Badge variant="warning" title={`Vence em ${dias} dia(s)`}>
        {validade}
      </Badge>
    )
  return <span>{validade}</span>
}

function ListaBadges({ itens, max = 3 }: { itens: string[]; max?: number }) {
  if (!itens.length) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex max-w-[22rem] gap-1 lg:flex-wrap">
      {itens.slice(0, max).map((i) => (
        <Badge key={i} variant="outline">
          {i}
        </Badge>
      ))}
      {itens.length > max && (
        <Badge variant="secondary" title={itens.slice(max).join(', ')}>
          +{itens.length - max}
        </Badge>
      )}
    </div>
  )
}

const num = (n: number) => <span className="block text-right tabular-nums">{formatarNumero(n)}</span>

const ordenarData = (a: string, b: string) => (dataParaTempo(a) ?? Infinity) - (dataParaTempo(b) ?? Infinity)

/** Busca global: casa sem acento/maiúsculas em qualquer coluna visível (e nas saídas internas de um grupo). */
export const buscaGlobal: FilterFn<Linha> = (row, columnId, valor: string) => {
  const termo = normalizarTexto(valor)
  if (!termo) return true
  const v = row.getValue(columnId)
  const texto = Array.isArray(v) ? v.join(' ') : String(v ?? '')
  return normalizarTexto(texto).includes(termo)
}

export interface OpcoesColunas {
  chaves: string[]
  dimensoes: string[]
  numericas: string[]
  temCodigo: boolean
  temLote: boolean
  temValidade: boolean
}

const ROTULOS_FIXOS: Record<string, string> = {
  expandir: '',
  quantidadeTotal: 'Quantidade total',
  totalMovimentos: 'Movimentos',
  lotes: 'Lotes',
  validades: 'Validades',
  codigo: 'Código',
  nome: 'Nome / Medicamento',
  quantidade: 'Quantidade',
  lote: 'Lote',
  validade: 'Validade',
}
const ESSENCIAIS = new Set(['quantidadeTotal', 'codigo', 'nome', 'quantidade'])

/** Rótulo legível de uma coluna a partir do id (g:, d:, t:, n: são prefixos internos). */
export function rotuloColuna(id: string): string {
  if (id in ROTULOS_FIXOS) return ROTULOS_FIXOS[id]
  const [prefixo, ...resto] = id.split(':')
  const nome = resto.join(':')
  if (prefixo === 't') return `Total ${nome}`
  return rotuloChave(nome)
}

const comMeta = (cols: Col[]): Col[] =>
  cols.map((c) => ({ ...c, meta: { rotulo: rotuloColuna(c.id!), essencial: ESSENCIAIS.has(c.id!) || c.id!.startsWith('g:') } }))

export function colunasAgrupadas(o: OpcoesColunas): Col[] {
  const g = (l: Linha) => l as LinhaAgrupadaDinamica
  const cols: Col[] = [
    {
      id: 'expandir',
      enableSorting: false,
      enableGlobalFilter: false,
      header: () => <span className="sr-only">Expandir</span>,
      cell: ({ row }) =>
        row.getCanExpand() ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={row.getToggleExpandedHandler()}
            aria-label={row.getIsExpanded() ? 'Recolher' : 'Ver saídas'}
            aria-expanded={row.getIsExpanded()}
          >
            {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
          </Button>
        ) : null,
    },
    ...o.chaves.map<Col>((k) => ({
      id: `g:${k}`,
      accessorFn: (l) => g(l).valoresAgrupamento[k],
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo={rotuloChave(k)} />,
      cell: ({ getValue }) => <span className="block max-w-[28rem] truncate">{String(getValue())}</span>,
      sortingFn: k === '__validade' ? (a, b, id) => ordenarData(a.getValue(id), b.getValue(id)) : 'alphanumeric',
    })),
    {
      id: 'quantidadeTotal',
      accessorFn: (l) => g(l).quantidadeTotal,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Qtd. total" alinhar="right" />,
      cell: ({ getValue }) => <span className="block text-right font-semibold tabular-nums">{formatarNumero(getValue<number>())}</span>,
      enableGlobalFilter: false,
    },
    {
      id: 'totalMovimentos',
      accessorFn: (l) => g(l).totalMovimentos,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Movimentos" alinhar="right" />,
      cell: ({ getValue }) => num(getValue<number>()),
      enableGlobalFilter: false,
    },
  ]
  if (o.temLote)
    cols.push({
      id: 'lotes',
      accessorFn: (l) => g(l).lotesResumo,
      header: 'Lotes',
      enableSorting: false,
      cell: ({ getValue }) => <ListaBadges itens={getValue<string[]>()} />,
    })
  if (o.temValidade)
    cols.push({
      id: 'validades',
      accessorFn: (l) => g(l).validadesResumo,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Próx. validade" />,
      sortingFn: (a, b, id) => ordenarData(a.getValue<string[]>(id)[0] ?? '', b.getValue<string[]>(id)[0] ?? ''),
      cell: ({ getValue }) => {
        const v = getValue<string[]>()
        return (
          <div className="flex items-center gap-1" title={v.join(', ')}>
            <BadgeValidade validade={v[0] ?? ''} />
            {v.length > 1 && <span className="text-muted-foreground text-xs">+{v.length - 1}</span>}
          </div>
        )
      },
    })
  for (const c of o.numericas)
    cols.push({
      id: `t:${c}`,
      accessorFn: (l) => g(l).totaisSecundarios[c] ?? 0,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo={`Σ ${c}`} alinhar="right" />,
      cell: ({ getValue }) => num(getValue<number>()),
      enableGlobalFilter: false,
    })
  return comMeta(cols)
}

export function colunasDetalhadas(o: OpcoesColunas): Col[] {
  const r = (l: Linha) => l as RegistroAdaptado
  const cols: Col[] = []
  if (o.temCodigo)
    cols.push({
      id: 'codigo',
      accessorFn: (l) => r(l).codigo,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Código" />,
    })
  cols.push(
    {
      id: 'nome',
      accessorFn: (l) => r(l).nome,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Nome / Medicamento" />,
      cell: ({ getValue }) => <span className="block max-w-[28rem] truncate">{getValue<string>()}</span>,
    },
    {
      id: 'quantidade',
      accessorFn: (l) => r(l).quantidade,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Quantidade" alinhar="right" />,
      cell: ({ getValue }) => <span className="block text-right font-semibold tabular-nums">{formatarNumero(getValue<number>())}</span>,
      enableGlobalFilter: false,
    },
  )
  if (o.temLote)
    cols.push({ id: 'lote', accessorFn: (l) => r(l).lote, header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Lote" /> })
  if (o.temValidade)
    cols.push({
      id: 'validade',
      accessorFn: (l) => r(l).validade,
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo="Validade" />,
      sortingFn: (a, b, id) => ordenarData(a.getValue(id), b.getValue(id)),
      cell: ({ getValue }) => <BadgeValidade validade={getValue<string>()} />,
    })
  for (const d of o.dimensoes)
    cols.push({
      id: `d:${d}`,
      accessorFn: (l) => valorChave(r(l), d),
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo={rotuloChave(d)} />,
    })
  for (const c of o.numericas)
    cols.push({
      id: `n:${c}`,
      accessorFn: (l) => {
        const v = r(l).campos[c]
        return typeof v === 'number' ? v : 0
      },
      header: ({ column }) => <CabecalhoOrdenavel column={column} titulo={c} alinhar="right" />,
      cell: ({ getValue }) => num(getValue<number>()),
      enableGlobalFilter: false,
    })
  return comMeta(cols)
}

/** Coluna da tabela interna (as saídas que aparecem ao expandir um grupo). */
export interface ColunaInterna {
  id: string
  rotulo: string
  essencial: boolean
  direita?: boolean
  render: (r: RegistroAdaptado) => ReactNode
}

/**
 * Colunas das saídas dentro de cada grupo. Usam os mesmos ids do modo Detalhado,
 * então a escolha feita aqui vale também para ele (e vice-versa).
 */
export function colunasInternas(o: OpcoesColunas): ColunaInterna[] {
  const cols: ColunaInterna[] = []
  const add = (id: string, render: ColunaInterna['render'], direita = false) =>
    cols.push({ id, rotulo: rotuloColuna(id), essencial: ESSENCIAIS.has(id), direita, render })
  if (o.temCodigo) add('codigo', (r) => r.codigo)
  add('nome', (r) => r.nome)
  add('quantidade', (r) => <span className="tabular-nums">{formatarNumero(r.quantidade)}</span>, true)
  if (o.temLote) add('lote', (r) => r.lote || '—')
  if (o.temValidade) add('validade', (r) => <BadgeValidade validade={r.validade} />)
  for (const d of o.dimensoes) add(`d:${d}`, (r) => valorChave(r, d))
  for (const c of o.numericas)
    add(`n:${c}`, (r) => <span className="tabular-nums">{formatarNumero(typeof r.campos[c] === 'number' ? (r.campos[c] as number) : 0)}</span>, true)
  return cols
}
