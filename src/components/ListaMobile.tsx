import type { Table as TTable } from '@tanstack/react-table'
import { ArrowDownUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BadgeValidade, type ColunaInterna, type Linha, type OpcoesColunas } from './columns'
import { valorChave } from '@/lib/consolidate'
import { formatarNumero } from '@/lib/normalize'
import { CHAVE, isAgrupada, rotuloChave, type LinhaAgrupadaDinamica, type RegistroAdaptado } from '@/lib/types'
import { cn } from '@/lib/utils'

const MAX_DETALHE = 100

/** Diz se uma coluna está visível (o painel "Colunas" também vale para os cartões). */
type Ve = (id: string) => boolean

/** Título e subtítulo do cartão: o nome em destaque e as demais chaves em linha menor. */
function titulos(g: LinhaAgrupadaDinamica, ve: Ve) {
  const chaves = g.chavesAgrupamento
  const principal = chaves.includes(CHAVE.nome) ? CHAVE.nome : chaves[chaves.length - 1]
  return {
    titulo: g.valoresAgrupamento[principal],
    sub: chaves
      .filter((k) => k !== principal && ve(`g:${k}`))
      .map((k) => (k === CHAVE.codigo ? `Cód. ${g.valoresAgrupamento[k]}` : g.valoresAgrupamento[k]))
      .join(' · '),
  }
}

function LinhaDetalhe({ r, internas }: { r: RegistroAdaptado; internas: ColunaInterna[] }) {
  const tem = (id: string) => internas.some((c) => c.id === id)
  const extras = internas.filter((c) => !['nome', 'quantidade', 'validade'].includes(c.id))
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0 text-xs">
        {tem('nome') && <p className="text-foreground truncate font-medium">{r.nome || r.codigo}</p>}
        {extras.length > 0 && (
          <p className="text-muted-foreground flex flex-wrap gap-x-1.5">
            {extras.map((c, i) => (
              <span key={c.id}>
                {i > 0 && '· '}
                {c.id === 'lote' ? 'Lote ' : c.id === 'codigo' ? 'Cód. ' : ''}
                {c.render(r)}
              </span>
            ))}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        {tem('quantidade') && <span className="text-sm font-semibold tabular-nums">{formatarNumero(r.quantidade)}</span>}
        {tem('validade') && r.validade && <BadgeValidade validade={r.validade} />}
      </div>
    </li>
  )
}

function CartaoGrupo({ g, aberto, alternar, opcoes, ve, internas }: { g: LinhaAgrupadaDinamica; aberto: boolean; alternar: () => void; opcoes: OpcoesColunas; ve: Ve; internas: ColunaInterna[] }) {
  const { titulo, sub } = titulos(g, ve)
  const lotes = ve('lotes') ? g.lotesResumo : []
  const numericas = opcoes.numericas.filter((c) => ve(`t:${c}`))
  return (
    <li className="bg-card overflow-hidden rounded-xl border shadow-xs">
      <button className="flex w-full items-start gap-3 p-4 text-left active:bg-muted/60" onClick={alternar} aria-expanded={aberto}>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="leading-snug font-medium break-words">{titulo}</p>
          {sub && <p className="text-muted-foreground truncate text-xs">{sub}</p>}
          <div className="flex flex-wrap items-center gap-1.5">
            {ve('validades') && g.validadesResumo[0] && <BadgeValidade validade={g.validadesResumo[0]} />}
            {lotes.slice(0, 2).map((l) => (
              <Badge key={l} variant="outline">
                {l}
              </Badge>
            ))}
            {lotes.length > 2 && <Badge variant="secondary">+{lotes.length - 2}</Badge>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className="text-xl font-semibold tabular-nums">{formatarNumero(g.quantidadeTotal)}</span>
          {ve('totalMovimentos') && <span className="text-muted-foreground text-xs">{g.totalMovimentos} mov.</span>}
          <ChevronDown className={cn('text-muted-foreground mt-1 size-4 transition-transform', aberto && 'rotate-180')} />
        </div>
      </button>
      {aberto && (
        <div className="bg-muted/40 border-t px-4">
          {numericas.length > 0 && (
            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-3 text-xs">
              {numericas.map((c) => (
                <span key={c}>
                  Σ {c}: <b className="text-foreground tabular-nums">{formatarNumero(g.totaisSecundarios[c] ?? 0)}</b>
                </span>
              ))}
            </div>
          )}
          <ul className="divide-y">
            {g.subRows.slice(0, MAX_DETALHE).map((r) => (
              <LinhaDetalhe key={r.id} r={r} internas={internas} />
            ))}
          </ul>
          {g.subRows.length > MAX_DETALHE && (
            <p className="text-muted-foreground pb-3 text-xs">Exibindo {MAX_DETALHE} de {g.subRows.length} saídas.</p>
          )}
        </div>
      )}
    </li>
  )
}

function CartaoRegistro({ r, opcoes, ve }: { r: RegistroAdaptado; opcoes: OpcoesColunas; ve: Ve }) {
  const dims = opcoes.dimensoes.filter((d) => (d !== CHAVE.arquivo || opcoes.dimensoes.length > 1) && ve(`d:${d}`))
  return (
    <li className="bg-card flex items-start gap-3 rounded-xl border p-4 shadow-xs">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="leading-snug font-medium break-words">{r.nome || '—'}</p>
        <p className="text-muted-foreground text-xs">
          {[ve('codigo') && r.codigo && `Cód. ${r.codigo}`, ve('lote') && r.lote && `Lote ${r.lote}`].filter(Boolean).join(' · ')}
        </p>
        <p className="text-muted-foreground line-clamp-2 text-xs">{dims.map((d) => valorChave(r, d)).join(' · ')}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xl font-semibold tabular-nums">{formatarNumero(r.quantidade)}</span>
        {ve('validade') && r.validade && <BadgeValidade validade={r.validade} />}
      </div>
    </li>
  )
}

/** No celular a tabela vira uma lista de cartões, com ordenação por seletor (não há cabeçalho para tocar). */
export function ListaMobile({ table, opcoes, internas }: { table: TTable<Linha>; opcoes: OpcoesColunas; internas: ColunaInterna[] }) {
  const linhas = table.getRowModel().rows
  const visib = table.getState().columnVisibility
  const ve: Ve = (id) => visib[id] !== false
  const ordenaveis = table.getAllLeafColumns().filter((c) => c.getCanSort())
  const sort = table.getState().sorting[0]
  const { pageIndex } = table.getState().pagination
  const total = table.getPrePaginationRowModel().rows.length
  const rotulo = (id: string) =>
    ({ quantidadeTotal: 'Quantidade', quantidade: 'Quantidade', totalMovimentos: 'Movimentos', validades: 'Validade', codigo: 'Código', nome: 'Nome', lote: 'Lote', validade: 'Validade' })[id] ??
    (id.startsWith('t:') ? `Σ ${id.slice(2)}` : rotuloChave(id.replace(/^[a-z]:/, '')))

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-sm">{formatarNumero(total)} resultado(s)</span>
        <div className="flex items-center gap-1">
          <Select
            value={sort?.id ?? ''}
            onValueChange={(id) => table.setSorting([{ id, desc: sort?.id === id ? sort.desc : true }])}
          >
            <SelectTrigger size="sm" className="max-w-[11rem]">
              <SelectValue placeholder="Ordenar" />
            </SelectTrigger>
            <SelectContent align="end">
              {ordenaveis.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {rotulo(c.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon-sm"
            className="size-8"
            aria-label={sort?.desc ? 'Ordem crescente' : 'Ordem decrescente'}
            onClick={() => sort && table.setSorting([{ id: sort.id, desc: !sort.desc }])}
          >
            <ArrowDownUp />
          </Button>
        </div>
      </div>

      {linhas.length ? (
        <ul className="space-y-2">
          {linhas.map((row) =>
            isAgrupada(row.original) ? (
              <CartaoGrupo key={row.id} g={row.original} aberto={row.getIsExpanded()} alternar={() => row.toggleExpanded()} opcoes={opcoes} ve={ve} internas={internas} />
            ) : (
              <CartaoRegistro key={row.id} r={row.original} opcoes={opcoes} ve={ve} />
            ),
          )}
        </ul>
      ) : (
        <p className="text-muted-foreground py-12 text-center text-sm">Nenhum resultado para os filtros atuais.</p>
      )}

      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-center gap-3 pt-1">
          <Button variant="outline" size="icon" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Página anterior">
            <ChevronLeft />
          </Button>
          <span className="text-sm tabular-nums">
            {pageIndex + 1} / {table.getPageCount()}
          </span>
          <Button variant="outline" size="icon" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Próxima página">
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  )
}
