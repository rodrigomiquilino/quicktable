import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { valoresDistintos, type FiltrosDimensao } from '@/lib/consolidate'
import { formatarNumero, normalizarTexto } from '@/lib/normalize'
import { rotuloChave, type RegistroAdaptado } from '@/lib/types'

/** Lista de valores de uma dimensão, com busca e "marcar todos". */
export function ListaValores({
  dimensao,
  registros,
  selecionados,
  onChange,
}: {
  dimensao: string
  registros: RegistroAdaptado[]
  selecionados: string[]
  onChange: (v: string[]) => void
}) {
  const [busca, setBusca] = useState('')
  const valores = useMemo(() => valoresDistintos(registros, dimensao), [registros, dimensao])
  const termo = normalizarTexto(busca)
  const visiveis = valores.filter((v) => normalizarTexto(v.valor).includes(termo)).slice(0, 300)
  return (
    <div className="space-y-2">
      {valores.length > 8 && (
        <Input placeholder="Buscar valor…" value={busca} onChange={(e) => setBusca(e.target.value)} className="h-9" />
      )}
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          {selecionados.length ? `${selecionados.length} de ${valores.length} selecionado(s)` : `${valores.length} valores`}
        </span>
        <div className="flex gap-3">
          <button className="text-primary font-medium hover:underline" onClick={() => onChange(valores.map((v) => v.valor))}>
            Marcar todos
          </button>
          <button className="text-primary font-medium hover:underline" onClick={() => onChange([])}>
            Limpar
          </button>
        </div>
      </div>
      <div className="grid max-h-64 gap-0.5 overflow-auto">
        {visiveis.map(({ valor, n }) => (
          <label key={valor} className="hover:bg-muted/60 flex min-h-9 items-center gap-2.5 rounded-md px-2 text-sm">
            <Checkbox
              checked={selecionados.includes(valor)}
              onCheckedChange={(v) => onChange(v === true ? [...selecionados, valor] : selecionados.filter((s) => s !== valor))}
            />
            <span className="flex-1 truncate">{valor}</span>
            <span className="text-muted-foreground text-xs tabular-nums">{formatarNumero(n)}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

export function FiltrosAtivos({ filtros, onChange }: { filtros: FiltrosDimensao; onChange: (f: FiltrosDimensao) => void }) {
  const itens = Object.entries(filtros).filter(([, v]) => v.length)
  if (!itens.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {itens.map(([k, v]) => (
        <Badge key={k} variant="secondary" className="h-7 gap-1 rounded-full pr-1 pl-3 text-xs">
          <span className="text-muted-foreground">{rotuloChave(k)}:</span>
          <span className="max-w-[14rem] truncate">{v.length > 2 ? `${v.slice(0, 2).join(', ')} +${v.length - 2}` : v.join(', ')}</span>
          <button
            className="hover:bg-background/80 grid size-5 place-items-center rounded-full"
            aria-label={`Remover filtro ${rotuloChave(k)}`}
            onClick={() => onChange({ ...filtros, [k]: [] })}
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <Button variant="link" size="sm" className="h-7" onClick={() => onChange({})}>
        Limpar filtros
      </Button>
    </div>
  )
}
