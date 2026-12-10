import type * as React from 'react'
import { useState } from 'react'
import type { Table as TTable, VisibilityState } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronDown, Columns3, Filter, Layers, Search, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ListaValores } from './Controles'
import type { ColunaInterna, Linha } from './columns'
import type { FiltrosDimensao } from '@/lib/consolidate'
import { normalizarTexto } from '@/lib/normalize'
import { CHAVE, rotuloChave, type RegistroAdaptado } from '@/lib/types'
import { cn } from '@/lib/utils'

export type AbaPainel = 'agrupar' | 'filtros' | 'colunas'
type Modo = 'agrupado' | 'detalhado'

interface Props {
  aberto: boolean
  onOpenChange: (v: boolean) => void
  aba: AbaPainel
  onAba: (a: AbaPainel) => void
  modo: Modo
  onModo: (m: Modo) => void
  opcoes: string[]
  chaves: string[]
  onChaves: (c: string[]) => void
  registros: RegistroAdaptado[]
  filtros: FiltrosDimensao
  onFiltros: (f: FiltrosDimensao) => void
  table: TTable<Linha>
  /** colunas possíveis para as saídas dentro de cada grupo */
  internas: ColunaInterna[]
  visInterna: VisibilityState
  onVisInterna: (v: VisibilityState) => void
  /** resumo ao vivo, ex.: "32 grupos · 46.386 unidades" */
  resumo: string
}

/** Um só lugar para controlar a visão: o que agrupa (e em que ordem), o que filtra e o que aparece. */
export function PainelVisao(p: Props) {
  const nFiltros = Object.values(p.filtros).filter((v) => v.length).length
  return (
    <Sheet open={p.aberto} onOpenChange={p.onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <div className="space-y-3 px-5 pt-4 pb-3 sm:pt-5">
          <div className="space-y-0.5 pr-8">
            <SheetTitle>Personalizar visão</SheetTitle>
            <SheetDescription className="hidden sm:block">Tudo muda na hora, na tabela e nas exportações.</SheetDescription>
          </div>
          <div className="bg-muted grid grid-cols-2 rounded-lg p-1" role="group" aria-label="Modo">
            {(['agrupado', 'detalhado'] as const).map((m) => (
              <button
                key={m}
                onClick={() => p.onModo(m)}
                aria-pressed={p.modo === m}
                className={cn(
                  'rounded-md px-3 py-1.5 text-left transition-colors',
                  p.modo === m ? 'bg-background dark:bg-input/40 shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="block text-sm font-medium">{m === 'agrupado' ? 'Agrupado' : 'Detalhado'}</span>
                <span className="hidden text-[11px] leading-tight opacity-80 sm:block">
                  {m === 'agrupado' ? 'Soma por medicamento, unidade…' : 'Cada saída numa linha'}
                </span>
              </button>
            ))}
          </div>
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
                <Columns3 /> Colunas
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
              <AbaColunas {...p} />
            </TabsContent>
          </div>
        </Tabs>
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <p className="text-muted-foreground min-w-0 truncate text-xs">{p.resumo}</p>
          <Button onClick={() => p.onOpenChange(false)} className="min-w-28 shrink-0">
            Pronto
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */

function Secao({ titulo, dica, acoes, children }: { titulo: string; dica?: string; acoes?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div>
          <h3 className="text-sm font-medium">{titulo}</h3>
          {dica && <p className="text-muted-foreground text-xs">{dica}</p>}
        </div>
        {acoes && <div className="flex gap-3 text-xs">{acoes}</div>}
      </div>
      {children}
    </section>
  )
}

const Acao = (props: React.ComponentProps<'button'>) => (
  <button className="text-primary font-medium underline-offset-2 hover:underline disabled:opacity-40 disabled:no-underline" {...props} />
)

/** Linha com interruptor, usada em agrupamento e colunas. */
function LinhaSwitch({
  rotulo,
  ligado,
  onChange,
  bloqueado,
  numero,
  extra,
}: {
  rotulo: string
  ligado: boolean
  onChange: (v: boolean) => void
  bloqueado?: boolean
  numero?: number
  extra?: React.ReactNode
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm transition-colors',
        ligado ? 'bg-card' : 'bg-transparent border-dashed text-muted-foreground',
      )}
    >
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2">
        <Switch checked={ligado} disabled={bloqueado} onCheckedChange={onChange} />
        {numero !== undefined && (
          <span className="bg-primary text-primary-foreground grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold">
            {numero}
          </span>
        )}
        <span className={cn('truncate', ligado && 'text-foreground font-medium')}>{rotulo}</span>
      </label>
      {extra}
    </div>
  )
}

/** Atalhos de agrupamento montados a partir dos campos que o arquivo tem. */
function atalhos(opcoes: string[]): { rotulo: string; chaves: string[] }[] {
  const base: string[] = opcoes.includes(CHAVE.codigo) ? [CHAVE.codigo, CHAVE.nome] : [CHAVE.nome]
  const out = [{ rotulo: 'Por medicamento', chaves: base }]
  const dims = opcoes.filter((o) => !([CHAVE.codigo, CHAVE.nome, CHAVE.lote, CHAVE.validade] as string[]).includes(o))
  for (const d of dims.slice(0, 3)) out.push({ rotulo: `Medicamento por ${rotuloChave(d).toLowerCase()}`, chaves: [...base, d] })
  if (opcoes.includes(CHAVE.lote)) out.push({ rotulo: 'Por lote', chaves: [...base, CHAVE.lote] })
  if (opcoes.includes(CHAVE.validade)) out.push({ rotulo: 'Por validade', chaves: [...base, CHAVE.validade] })
  for (const d of dims.slice(0, 2)) out.push({ rotulo: `Total por ${rotuloChave(d).toLowerCase()}`, chaves: [d] })
  return out
}

function AbaAgrupar({ modo, onModo, opcoes, chaves, onChaves }: Props) {
  if (modo === 'detalhado')
    return (
      <div className="bg-muted/50 space-y-3 rounded-xl border p-4 text-sm">
        <p>No modo Detalhado cada saída aparece numa linha, sem somar.</p>
        <Button size="sm" onClick={() => onModo('agrupado')}>
          Usar modo Agrupado
        </Button>
      </div>
    )
  const mover = (i: number, d: -1 | 1) => {
    const n = [...chaves]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    onChaves(n)
  }
  const mesmo = (a: string[]) => a.length === chaves.length && a.every((k, i) => chaves[i] === k)
  const inativos = opcoes.filter((o) => !chaves.includes(o))
  return (
    <div className="space-y-6">
      <Secao titulo="Atalhos" dica="Um toque monta os agrupamentos mais comuns.">
        <div className="flex flex-wrap gap-2">
          {atalhos(opcoes).map((a) => (
            <Button
              key={a.rotulo}
              size="sm"
              variant={mesmo(a.chaves) ? 'default' : 'outline'}
              className="h-8 rounded-full"
              onClick={() => onChaves(a.chaves)}
            >
              {mesmo(a.chaves) && <Sparkles />} {a.rotulo}
            </Button>
          ))}
        </div>
      </Secao>
      <Secao titulo="Somar por" dica="Ligue os campos que formam cada grupo. A ordem define as primeiras colunas.">
        <div className="space-y-1.5">
          {chaves.map((k, i) => (
            <LinhaSwitch
              key={k}
              rotulo={rotuloChave(k)}
              ligado
              numero={i + 1}
              bloqueado={chaves.length === 1}
              onChange={() => onChaves(chaves.filter((c) => c !== k))}
              extra={
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${rotuloChave(k)}`}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" size="icon-sm" disabled={i === chaves.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${rotuloChave(k)}`}>
                    <ArrowDown />
                  </Button>
                </div>
              }
            />
          ))}
          {inativos.map((k) => (
            <LinhaSwitch key={k} rotulo={rotuloChave(k)} ligado={false} onChange={() => onChaves([...chaves, k])} />
          ))}
        </div>
      </Secao>
    </div>
  )
}

function AbaFiltros({ opcoes, registros, filtros, onFiltros }: Props) {
  const [aberta, setAberta] = useState<string | null>(() => opcoes.find((o) => filtros[o]?.length) ?? null)
  const n = Object.values(filtros).filter((v) => v.length).length
  return (
    <Secao
      titulo="Mostrar só"
      dica="Os filtros valem antes da soma: os totais mostram só o que está marcado."
      acoes={
        <Acao onClick={() => onFiltros({})} disabled={!n}>
          Limpar filtros
        </Acao>
      }
    >
      <div className="space-y-2">
        {opcoes.map((d) => {
          const sel = filtros[d] ?? []
          const expandida = aberta === d
          return (
            <div key={d} className={cn('rounded-lg border', expandida && 'bg-muted/30', sel.length > 0 && 'border-primary/40')}>
              <button
                className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm"
                onClick={() => setAberta(expandida ? null : d)}
                aria-expanded={expandida}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{rotuloChave(d)}</span>
                  {sel.length > 0 && !expandida && (
                    <span className="text-muted-foreground block truncate text-xs">{sel.join(', ')}</span>
                  )}
                </span>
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
    </Secao>
  )
}

function AbaColunas(p: Props) {
  const [alvo, setAlvo] = useState<'tabela' | 'saidas'>('tabela')
  const [busca, setBusca] = useState('')
  const agrupado = p.modo === 'agrupado'
  const lado = agrupado ? alvo : 'tabela'
  const termo = normalizarTexto(busca)

  // tabela principal: visibilidade da própria TanStack Table
  const principais = p.table
    .getAllLeafColumns()
    .filter((c) => c.id !== 'expandir')
    .map((c) => ({ id: c.id, rotulo: c.columnDef.meta?.rotulo ?? c.id, essencial: !!c.columnDef.meta?.essencial, ligado: c.getIsVisible() }))
  // saídas dentro dos grupos: compartilham a escolha do modo Detalhado
  const internas = p.internas
    .filter((c) => !(c.id.startsWith('d:') && p.chaves.includes(c.id.slice(2))))
    .map((c) => ({ id: c.id, rotulo: c.rotulo, essencial: c.essencial, ligado: p.visInterna[c.id] !== false }))

  const lista = lado === 'tabela' ? principais : internas
  const ligadas = lista.filter((c) => c.ligado).length
  const definir = (v: VisibilityState) => (lado === 'tabela' ? p.table.setColumnVisibility(v) : p.onVisInterna({ ...p.visInterna, ...v }))
  const alternar = (id: string, v: boolean) => definir(lado === 'tabela' ? { ...p.table.getState().columnVisibility, [id]: v } : { [id]: v })

  return (
    <div className="space-y-4">
      {agrupado && (
        <div className="bg-muted grid grid-cols-2 rounded-lg p-1 text-sm" role="group" aria-label="Qual tabela">
          {(
            [
              ['tabela', 'Tabela de grupos'],
              ['saidas', 'Saídas de cada grupo'],
            ] as const
          ).map(([v, r]) => (
            <button
              key={v}
              aria-pressed={alvo === v}
              onClick={() => setAlvo(v)}
              className={cn('rounded-md px-2 py-1.5 font-medium transition-colors', alvo === v ? 'bg-background dark:bg-input/40 shadow-sm' : 'text-muted-foreground')}
            >
              {r}
            </button>
          ))}
        </div>
      )}
      <Secao
        titulo={lado === 'tabela' ? 'Colunas visíveis' : 'Colunas ao expandir um grupo'}
        dica={
          lado === 'tabela'
            ? `${ligadas} de ${lista.length} ligadas. A exportação segue esta escolha.`
            : `${ligadas} de ${lista.length} ligadas. Vale também para o modo Detalhado.`
        }
        acoes={
          <>
            <Acao onClick={() => definir(Object.fromEntries(lista.map((c) => [c.id, true])))}>Todas</Acao>
            <Acao onClick={() => definir(Object.fromEntries(lista.map((c) => [c.id, c.essencial])))}>Só essenciais</Acao>
          </>
        }
      >
        {lista.length > 8 && (
          <div className="relative">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input placeholder="Buscar coluna…" value={busca} onChange={(e) => setBusca(e.target.value)} className="h-9 pl-9" />
          </div>
        )}
        <div className="space-y-1.5">
          {lista
            .filter((c) => normalizarTexto(c.rotulo).includes(termo))
            .map((c) => (
              <LinhaSwitch
                key={c.id}
                rotulo={c.rotulo}
                ligado={c.ligado}
                bloqueado={c.ligado && ligadas === 1}
                onChange={(v) => alternar(c.id, v)}
                extra={c.essencial ? <Badge variant="secondary" className="text-[10px]">essencial</Badge> : undefined}
              />
            ))}
        </div>
      </Secao>
    </div>
  )
}
