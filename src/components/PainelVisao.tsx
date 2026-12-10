import { useState } from 'react'
import type { Table as TTable } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronDown, Columns3, Eye, Filter, Layers, Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ListaValores } from './Controles'
import type { Linha } from './columns'
import type { FiltrosDimensao } from '@/lib/consolidate'
import { rotuloChave, type RegistroAdaptado } from '@/lib/types'
import { cn } from '@/lib/utils'

export type AbaPainel = 'agrupar' | 'filtros' | 'colunas'

interface Props {
  aberto: boolean
  onOpenChange: (v: boolean) => void
  aba: AbaPainel
  onAba: (a: AbaPainel) => void
  modo: 'agrupado' | 'detalhado'
  onModo: (m: 'agrupado' | 'detalhado') => void
  opcoes: string[]
  chaves: string[]
  onChaves: (c: string[]) => void
  registros: RegistroAdaptado[]
  filtros: FiltrosDimensao
  onFiltros: (f: FiltrosDimensao) => void
  table: TTable<Linha>
}

/** Um só lugar para controlar a visão: o que agrupa (e em que ordem), o que filtra e o que aparece. */
export function PainelVisao(p: Props) {
  const nFiltros = Object.values(p.filtros).filter((v) => v.length).length
  const ocultas = p.table.getAllLeafColumns().filter((c) => c.id !== 'expandir' && !c.getIsVisible()).length
  return (
    <Sheet open={p.aberto} onOpenChange={p.onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div className="space-y-1 px-5 pt-4 pb-3 sm:pt-5">
          <SheetTitle>Personalizar visão</SheetTitle>
          <SheetDescription>As mudanças aparecem na hora, na tabela e nas exportações.</SheetDescription>
        </div>
        <Tabs value={p.aba} onValueChange={(v) => p.onAba(v as AbaPainel)} className="min-h-0 flex-1 gap-0">
          <div className="px-5">
            <TabsList>
              <TabsTrigger value="agrupar">
                <Layers /> Agrupar
              </TabsTrigger>
              <TabsTrigger value="filtros">
                <Filter /> Filtros {nFiltros > 0 && <Badge className="h-4 min-w-4 px-1 text-[10px]">{nFiltros}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="colunas">
                <Columns3 /> Colunas {ocultas > 0 && <Badge variant="secondary" className="h-4 min-w-4 px-1 text-[10px]">-{ocultas}</Badge>}
              </TabsTrigger>
            </TabsList>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <TabsContent value="agrupar">
              <AbaAgrupar {...p} />
            </TabsContent>
            <TabsContent value="filtros">
              <AbaFiltros {...p} />
            </TabsContent>
            <TabsContent value="colunas">
              <AbaColunas table={p.table} />
            </TabsContent>
          </div>
        </Tabs>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-3">
          <Button variant="ghost" size="sm" onClick={() => p.onFiltros({})} disabled={!nFiltros}>
            Limpar filtros
          </Button>
          <Button onClick={() => p.onOpenChange(false)} className="min-w-28">
            Pronto
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function AbaAgrupar({ modo, onModo, opcoes, chaves, onChaves }: Props) {
  const disponiveis = opcoes.filter((o) => !chaves.includes(o))
  const mover = (i: number, d: -1 | 1) => {
    const n = [...chaves]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    onChaves(n)
  }
  if (modo === 'detalhado')
    return (
      <div className="bg-muted/50 space-y-3 rounded-xl border p-4 text-sm">
        <p>No modo Detalhado cada saída aparece numa linha, sem somar. Para agrupar e somar, mude para o modo Agrupado.</p>
        <Button size="sm" onClick={() => onModo('agrupado')}>
          Usar modo Agrupado
        </Button>
      </div>
    )
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h3 className="text-sm font-medium">Agrupando por</h3>
        <p className="text-muted-foreground text-xs">
          As quantidades são somadas para cada combinação destes campos. A ordem define as primeiras colunas da tabela.
        </p>
        <ol className="space-y-1.5">
          {chaves.map((k, i) => (
            <li key={k} className="bg-card flex h-11 items-center gap-2 rounded-lg border pr-1 pl-3 text-sm">
              <span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full text-[11px] font-semibold">
                {i + 1}
              </span>
              <span className="flex-1 truncate font-medium">{rotuloChave(k)}</span>
              <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${rotuloChave(k)}`}>
                <ArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={i === chaves.length - 1}
                onClick={() => mover(i, 1)}
                aria-label={`Descer ${rotuloChave(k)}`}
              >
                <ArrowDown />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={chaves.length === 1}
                title={chaves.length === 1 ? 'Mantenha ao menos um campo' : undefined}
                onClick={() => onChaves(chaves.filter((c) => c !== k))}
                aria-label={`Remover ${rotuloChave(k)}`}
              >
                <X />
              </Button>
            </li>
          ))}
        </ol>
      </section>
      {disponiveis.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Adicionar campo</h3>
          <div className="flex flex-wrap gap-2">
            {disponiveis.map((k) => (
              <Button key={k} variant="outline" size="sm" className="h-9 rounded-full" onClick={() => onChaves([...chaves, k])}>
                <Plus /> {rotuloChave(k)}
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function AbaFiltros({ opcoes, registros, filtros, onFiltros }: Props) {
  const [aberta, setAberta] = useState<string | null>(() => opcoes.find((o) => filtros[o]?.length) ?? null)
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">
        Os filtros são aplicados antes da soma, então os totais mostram só o que está selecionado.
      </p>
      {opcoes.map((d) => {
        const sel = filtros[d] ?? []
        const expandida = aberta === d
        return (
          <div key={d} className={cn('rounded-lg border', expandida && 'bg-muted/30')}>
            <button
              className="flex h-11 w-full items-center gap-2 px-3 text-left text-sm"
              onClick={() => setAberta(expandida ? null : d)}
              aria-expanded={expandida}
            >
              <span className="flex-1 truncate font-medium">{rotuloChave(d)}</span>
              {sel.length > 0 && <Badge>{sel.length}</Badge>}
              <ChevronDown className={cn('text-muted-foreground size-4 transition-transform', expandida && 'rotate-180')} />
            </button>
            {expandida && (
              <div className="border-t px-2 pt-2 pb-2">
                <ListaValores dimensao={d} registros={registros} selecionados={sel} onChange={(v) => onFiltros({ ...filtros, [d]: v })} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function AbaColunas({ table }: { table: TTable<Linha> }) {
  const colunas = table.getAllLeafColumns().filter((c) => c.id !== 'expandir')
  const visiveis = colunas.filter((c) => c.getIsVisible()).length
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-muted-foreground text-xs">
          {visiveis} de {colunas.length} colunas visíveis. A exportação segue esta escolha.
        </p>
        <div className="flex shrink-0 gap-3 text-xs">
          <button className="text-primary font-medium hover:underline" onClick={() => table.resetColumnVisibility()}>
            Mostrar todas
          </button>
          <button
            className="text-primary font-medium hover:underline"
            onClick={() =>
              table.setColumnVisibility(
                Object.fromEntries(colunas.map((c) => [c.id, !!c.columnDef.meta?.essencial])),
              )
            }
          >
            Só essenciais
          </button>
        </div>
      </div>
      <div className="grid gap-1">
        {colunas.map((c) => {
          const ultima = c.getIsVisible() && visiveis === 1
          return (
            <label key={c.id} className="hover:bg-muted/60 flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm">
              <Checkbox checked={c.getIsVisible()} disabled={ultima} onCheckedChange={(v) => c.toggleVisibility(v === true)} />
              <span className="flex-1 truncate">{c.columnDef.meta?.rotulo ?? c.id}</span>
              {c.columnDef.meta?.essencial && <Eye className="text-muted-foreground size-4" aria-label="Essencial" />}
            </label>
          )
        })}
      </div>
    </div>
  )
}
