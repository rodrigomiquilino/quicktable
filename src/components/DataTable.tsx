import { Fragment } from 'react'
import { flexRender, type Table as TTable } from '@tanstack/react-table'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { type ColunaInterna, type Linha, type OpcoesColunas } from './columns'
import { cn } from '@/lib/utils'
import { formatarNumero } from '@/lib/normalize'
import { isAgrupada, type RegistroAdaptado } from '@/lib/types'

const MAX_DETALHE = 200

/** Linha de detalhe: as saídas individuais que compõem a soma do grupo, com as colunas escolhidas. */
function Detalhe({ subRows, internas }: { subRows: RegistroAdaptado[]; internas: ColunaInterna[] }) {
  return (
    <div className="bg-muted/40 rounded-md border p-2">
      <p className="text-muted-foreground mb-1 px-2 text-xs">
        {subRows.length} saída(s) que compõem este total
        {subRows.length > MAX_DETALHE && ` — exibindo as primeiras ${MAX_DETALHE}`}
      </p>
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            {internas.map((c) => (
              <TableHead key={c.id} className={cn(c.direita && 'text-right')}>
                {c.rotulo}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {subRows.slice(0, MAX_DETALHE).map((r) => (
            <TableRow key={r.id}>
              {internas.map((c) => (
                <TableCell key={c.id} className={cn(c.direita && 'text-right')}>
                  {c.render(r)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function DataTable({ table, internas }: { table: TTable<Linha>; opcoes: OpcoesColunas; internas: ColunaInterna[] }) {
  const linhas = table.getRowModel().rows
  const nCols = table.getVisibleLeafColumns().length
  const { pageIndex, pageSize } = table.getState().pagination
  const total = table.getPrePaginationRowModel().rows.length

  return (
    <div className="space-y-3">
      <div className="rounded-md border">
        <Table>
          <TableHeader className="bg-muted/50 sticky top-0">
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((h) => (
                  <TableHead key={h.id} className={h.column.id === 'expandir' ? 'w-10' : undefined}>
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {linhas.length ? (
              linhas.map((row) => (
                <Fragment key={row.id}>
                  <TableRow data-state={row.getIsExpanded() ? 'selected' : undefined}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                  {row.getIsExpanded() && isAgrupada(row.original) && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={nCols} className="p-2 whitespace-normal">
                        <Detalhe subRows={row.original.subRows} internas={internas} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={nCols} className="text-muted-foreground h-24 text-center">
                  Nenhum resultado para os filtros atuais.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {total === 0 ? 0 : pageIndex * pageSize + 1}–{Math.min(total, (pageIndex + 1) * pageSize)} de{' '}
          {formatarNumero(total)} linha(s)
        </span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Linhas por página</span>
          <Select value={String(pageSize)} onValueChange={(v) => table.setPageSize(Number(v))}>
            <SelectTrigger size="sm" className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[25, 50, 100, 250, 1000].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Página anterior">
            <ChevronLeft />
          </Button>
          <span className="tabular-nums">
            {pageIndex + 1} / {Math.max(1, table.getPageCount())}
          </span>
          <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Próxima página">
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  )
}
