import type { ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Columns3, RotateCcw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { extrairLinhasDados, mappingDosPapeis, papeisDoMapping } from '@/lib/inference'
import type { FonteImportada, PapelColuna, PlanilhaBruta, SchemaMapping } from '@/lib/types'

export const ROTULO_PAPEL: Record<PapelColuna, string> = {
  codigo: 'Código',
  nome: 'Nome / Medicamento',
  quantidade: 'Quantidade (soma)',
  lote: 'Lote',
  validade: 'Validade',
  loteValidade: 'Lote + Validade (juntos)',
  dimensao: 'Dimensão (agrupável)',
  ignorar: 'Extra (manter, não agrupar)',
}
const UNICOS: PapelColuna[] = ['codigo', 'nome', 'quantidade', 'lote', 'validade', 'loteValidade']

interface Props {
  fontes: FonteImportada[]
  brutos: Record<string, PlanilhaBruta[]>
  onAplicar: (fonteId: string, mapping: SchemaMapping, lembrar: boolean) => void
  onCabecalho: (fonteId: string, linha: number) => void
  onRestaurar: (fonteId: string) => void
  trigger?: ReactNode
}

export function MappingDialog({ fontes, brutos, onAplicar, onCabecalho, onRestaurar, trigger }: Props) {
  const [aberto, setAberto] = useState(false)
  const [fonteId, setFonteId] = useState(fontes[0]?.id)
  const fonte = fontes.find((f) => f.id === fonteId) ?? fontes[0]
  const [papeis, setPapeis] = useState<Record<string, PapelColuna>>({})
  const [lembrar, setLembrar] = useState(true)

  useEffect(() => {
    if (fonte) setPapeis(papeisDoMapping(fonte.estrutura.cabecalhos, fonte.estrutura.mapping))
  }, [fonte, aberto])

  const linhas = useMemo(() => brutos[fonte?.id ?? '']?.find((p) => p.nome === fonte?.aba)?.linhas ?? [], [brutos, fonte])
  const amostras = useMemo(() => {
    if (!fonte) return {}
    const { dados } = extrairLinhasDados(linhas, fonte.estrutura.linhaCabecalho)
    return Object.fromEntries(
      fonte.estrutura.cabecalhos.map((c, i) => [
        c,
        [...new Set(dados.slice(0, 50).map((l) => l[i]).filter((v) => v !== null).map(String))].slice(0, 3),
      ]),
    )
  }, [fonte, linhas])

  if (!fonte) return null
  const cab = fonte.estrutura.cabecalhos

  const mudar = (coluna: string, papel: PapelColuna) =>
    setPapeis((p) => {
      const novo = { ...p }
      // papéis únicos: quem tinha o papel antes vira "extra"
      if (UNICOS.includes(papel)) for (const c of cab) if (novo[c] === papel) novo[c] = 'ignorar'
      novo[coluna] = papel
      return novo
    })

  const mapping = mappingDosPapeis(cab, papeis)
  const valido = !!mapping.quantidade && (!!mapping.nome || !!mapping.codigo)

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {trigger ?? (
        <Button variant="outline">
          <Columns3 /> Mapeamento das colunas
        </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Mapeamento das colunas</DialogTitle>
          <DialogDescription>
            Confira o que o sistema detectou e corrija o papel de cada coluna. Todas as colunas continuam preservadas nos
            dados.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-3">
          {fontes.length > 1 && (
            <label className="grid w-full gap-1 text-sm sm:w-auto">
              Arquivo
              <Select value={fonte.id} onValueChange={setFonteId}>
                <SelectTrigger className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {fontes.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.arquivo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          )}
          <label className="grid w-full min-w-0 gap-1 text-sm sm:w-auto">
            Linha do cabeçalho
            <Select value={String(fonte.estrutura.linhaCabecalho)} onValueChange={(v) => onCabecalho(fonte.id, Number(v))}>
              <SelectTrigger className="w-full max-w-full overflow-hidden sm:w-80 [&>span]:min-w-0 [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {linhas.slice(0, 30).map((l, i) => {
                  const txt = l.filter((c) => c !== null).join(' · ')
                  return txt ? (
                    <SelectItem key={i} value={String(i)}>
                      {`${i + 1}: ${txt.slice(0, 60)}`}
                    </SelectItem>
                  ) : null
                })}
              </SelectContent>
            </Select>
          </label>
          <div className="text-muted-foreground flex gap-2 pb-2 text-xs">
            <Badge variant="outline">decimal “{fonte.estrutura.separadorDecimal}”</Badge>
            {fonte.mappingSalvo && <Badge variant="secondary">mapeamento lembrado</Badge>}
          </div>
        </div>

        <div className="max-h-[50vh] overflow-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coluna no arquivo</TableHead>
                <TableHead className="hidden sm:table-cell">Exemplos</TableHead>
                <TableHead>Papel</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cab.map((c) => (
                <TableRow key={c}>
                  <TableCell className="max-w-[8rem] truncate font-medium sm:max-w-none" title={c}>{c}</TableCell>
                  <TableCell className="text-muted-foreground hidden max-w-[18rem] truncate text-xs sm:table-cell">
                    {(amostras[c] ?? []).join(' · ') || '—'}
                  </TableCell>
                  <TableCell>
                    <Select value={papeis[c] ?? 'ignorar'} onValueChange={(v) => mudar(c, v as PapelColuna)}>
                      <SelectTrigger size="sm" className="w-[10.5rem] sm:w-56">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(ROTULO_PAPEL) as PapelColuna[]).map((p) => (
                          <SelectItem key={p} value={p}>
                            {ROTULO_PAPEL[p]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {!valido && (
          <p className="text-destructive text-sm">Defina ao menos a coluna de Quantidade e a de Nome ou Código.</p>
        )}

        <DialogFooter className="gap-3 sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={lembrar} onCheckedChange={(v) => setLembrar(v === true)} />
              Lembrar para relatórios com este cabeçalho
            </label>
            <Button variant="ghost" size="sm" onClick={() => onRestaurar(fonte.id)}>
              <RotateCcw /> Detecção automática
            </Button>
          </div>
          <Button
            disabled={!valido}
            onClick={() => {
              onAplicar(fonte.id, mapping, lembrar)
              setAberto(false)
            }}
          >
            Aplicar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
