import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Filter, Layers, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { valoresDistintos, type FiltrosDimensao } from '@/lib/consolidate'
import { normalizarTexto } from '@/lib/normalize'
import { rotuloChave, type RegistroAdaptado } from '@/lib/types'

/** Checkboxes gerados dinamicamente a partir das colunas disponíveis (sempre ao menos 1 ativo). */
export function AgruparPor({
  opcoes,
  ativas,
  onChange,
  trigger,
}: {
  opcoes: string[]
  ativas: string[]
  onChange: (v: string[]) => void
  /** botão alternativo (ex.: barra inferior no celular) */
  trigger?: ReactNode
}) {
  const alternar = (k: string, marcado: boolean) => {
    if (marcado) onChange(opcoes.filter((o) => o === k || ativas.includes(o)))
    else if (ativas.length > 1) onChange(ativas.filter((a) => a !== k))
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        {trigger ?? (
        <Button variant="outline">
          <Layers /> Agrupar por
          <Badge variant="secondary">{ativas.length}</Badge>
        </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <p className="mb-2 text-sm font-medium">Dimensões de agrupamento</p>
        <div className="grid max-h-72 gap-2 overflow-auto">
          {opcoes.map((k) => {
            const marcado = ativas.includes(k)
            const unico = marcado && ativas.length === 1
            return (
              <label key={k} className="flex items-center gap-2 text-sm" title={unico ? 'Mantenha ao menos uma dimensão' : undefined}>
                <Checkbox checked={marcado} disabled={unico} onCheckedChange={(v) => alternar(k, v === true)} />
                {rotuloChave(k)}
              </label>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function FiltrosDimensoes({
  dimensoes,
  registros,
  filtros,
  onChange,
  trigger,
}: {
  dimensoes: string[]
  registros: RegistroAdaptado[]
  filtros: FiltrosDimensao
  onChange: (f: FiltrosDimensao) => void
  trigger?: ReactNode
}) {
  const [dim, setDim] = useState(dimensoes[0] ?? '')
  const [busca, setBusca] = useState('')
  const atual = dimensoes.includes(dim) ? dim : dimensoes[0]
  const valores = useMemo(() => (atual ? valoresDistintos(registros, atual) : []), [registros, atual])
  const visiveis = valores.filter((v) => normalizarTexto(v.valor).includes(normalizarTexto(busca))).slice(0, 300)
  const sel = filtros[atual] ?? []
  const ativos = Object.values(filtros).reduce((s, v) => s + (v.length ? 1 : 0), 0)

  const set = (k: string, v: string[]) => onChange({ ...filtros, [k]: v })

  return (
    <Popover>
      <PopoverTrigger asChild>
        {trigger ?? (
        <Button variant="outline" disabled={!dimensoes.length}>
          <Filter /> Filtros
          {ativos > 0 && <Badge>{ativos}</Badge>}
        </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="grid gap-2">
          <Select value={atual} onValueChange={(v) => { setDim(v); setBusca('') }}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Dimensão" />
            </SelectTrigger>
            <SelectContent>
              {dimensoes.map((d) => (
                <SelectItem key={d} value={d}>
                  {rotuloChave(d)} {filtros[d]?.length ? `(${filtros[d].length})` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder="Buscar valor…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <div className="flex justify-between text-xs">
            <button className="underline" onClick={() => set(atual, valores.map((v) => v.valor))}>
              Marcar todos
            </button>
            <button className="underline" onClick={() => set(atual, [])}>
              Limpar
            </button>
          </div>
          <Separator />
          <div className="grid max-h-64 gap-1.5 overflow-auto">
            {visiveis.map(({ valor, n }) => (
              <label key={valor} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={sel.includes(valor)}
                  onCheckedChange={(v) => set(atual, v === true ? [...sel, valor] : sel.filter((s) => s !== valor))}
                />
                <span className="flex-1 truncate">{valor}</span>
                <span className="text-muted-foreground text-xs tabular-nums">{n}</span>
              </label>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function FiltrosAtivos({ filtros, onChange }: { filtros: FiltrosDimensao; onChange: (f: FiltrosDimensao) => void }) {
  const itens = Object.entries(filtros).filter(([, v]) => v.length)
  if (!itens.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {itens.map(([k, v]) => (
        <Badge key={k} variant="secondary" className="gap-1 pr-1">
          {rotuloChave(k)}: {v.length > 2 ? `${v.slice(0, 2).join(', ')} +${v.length - 2}` : v.join(', ')}
          <button aria-label={`Remover filtro ${rotuloChave(k)}`} onClick={() => onChange({ ...filtros, [k]: [] })}>
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <Button variant="link" size="sm" onClick={() => onChange({})}>
        Limpar filtros
      </Button>
    </div>
  )
}
