import { useTema } from '@/hooks/useTema'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ExpandedState,
  type SortingState,
} from '@tanstack/react-table'
import { AlertTriangle, CheckCircle2, Moon, Sun, FileSpreadsheet, ShieldCheck, Trash2, FileText, Loader2, Search, Sheet, Upload, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { buscaGlobal, colunasAgrupadas, colunasDetalhadas, type Linha, type OpcoesColunas } from '@/components/columns'
import { AgruparPor, FiltrosAtivos, FiltrosDimensoes } from '@/components/Controles'
import { DataTable } from '@/components/DataTable'
import { MappingDialog } from '@/components/MappingDialog'
import { QrDialog } from '@/components/QrDialog'
import { canonicoDimensao, ehSomavel } from '@/lib/inference'
import { consolidar, filtrarRegistros, type FiltrosDimensao } from '@/lib/consolidate'
import { baixar, montarExportacao, nomeArquivoExportacao } from '@/lib/exporters'
import { lerArquivo, montarFonte, reaplicarMapping, redetectarComCabecalho } from '@/lib/importar'
import { apagarTudo, contarMappingsSalvos, esquecerMapping, salvarMapping } from '@/lib/mappingStore'
import { formatarNumero } from '@/lib/normalize'
import { CHAVE, isAgrupada, type FonteImportada, type PlanilhaBruta, type SchemaMapping } from '@/lib/types'

const EXEMPLOS = ['saidas-farmacia-nov.xlsx', 'consumo-almoxarifado-dez.csv']
const ACEITOS = '.xlsx,.xls,.csv,.txt'

type Modo = 'agrupado' | 'detalhado'

export default function HomePage() {
  const [fontes, setFontes] = useState<FonteImportada[]>([])
  const [brutos, setBrutos] = useState<Record<string, PlanilhaBruta[]>>({})
  const [carregando, setCarregando] = useState(false)
  const [erros, setErros] = useState<string[]>([])
  const [arrastando, setArrastando] = useState(false)
  const [modo, setModo] = useState<Modo>('agrupado')
  const [chaves, setChaves] = useState<string[]>([])
  const [filtros, setFiltros] = useState<FiltrosDimensao>({})
  const [busca, setBusca] = useState('')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'quantidadeTotal', desc: true }])
  const [expanded, setExpanded] = useState<ExpandedState>({})
  const inputRef = useRef<HTMLInputElement>(null)
  const [salvos, setSalvos] = useState(contarMappingsSalvos)
  const { tema, alternar: alternarTema } = useTema()

  /* ---------------- importação ---------------- */

  const importar = useCallback(async (arquivos: { nome: string; ler: () => Promise<PlanilhaBruta[]> }[]) => {
    setCarregando(true)
    setErros([])
    const novas: FonteImportada[] = []
    const novosBrutos: Record<string, PlanilhaBruta[]> = {}
    const falhas: string[] = []
    for (const a of arquivos) {
      try {
        const planilhas = await a.ler()
        const f = montarFonte(a.nome, planilhas)
        novas.push(f)
        novosBrutos[f.id] = planilhas
      } catch (e) {
        falhas.push(`${a.nome}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    setBrutos((b) => ({ ...b, ...novosBrutos }))
    setFontes((f) => [...f, ...novas])
    setErros(falhas)
    setCarregando(false)
  }, [])

  const importarArquivos = (lista: FileList | File[]) =>
    importar([...lista].map((file) => ({ nome: file.name, ler: () => lerArquivo(file) })))

  const carregarExemplo = (nome: string) =>
    importar([
      {
        nome,
        ler: async () => {
          const r = await fetch(`${import.meta.env.BASE_URL}exemplos/${nome}`)
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          return lerArquivo(new File([await r.blob()], nome))
        },
      },
    ])

  const atualizarFonte = (f: FonteImportada) => setFontes((fs) => fs.map((x) => (x.id === f.id ? f : x)))
  const remover = (id: string) => {
    setFontes((fs) => fs.filter((f) => f.id !== id))
    setBrutos((b) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== id)))
  }

  /* ---------------- dados derivados ---------------- */

  const registros = useMemo(() => fontes.flatMap((f) => f.registros), [fontes])
  const multiplas = fontes.length > 1

  const dimensoes = useMemo(() => {
    const s = new Set<string>()
    for (const f of fontes) f.estrutura.mapping.dimensoesAgrupaveis.forEach((d) => s.add(canonicoDimensao(d)))
    return [...(multiplas ? [CHAVE.arquivo] : []), ...s]
  }, [fontes, multiplas])

  /** colunas numéricas não mapeadas => totais secundários (ex.: Solicitado, Valor) */
  const numericas = useMemo(() => {
    const s = new Set<string>()
    for (const f of fontes) {
      const m = f.estrutura.mapping
      const usadas = new Set([m.codigo, m.nome, m.quantidade, m.lote, m.validade, m.loteValidade, ...m.dimensoesAgrupaveis])
      f.estrutura.numericas.filter((c) => !usadas.has(c) && ehSomavel(c)).forEach((c) => s.add(c))
    }
    return [...s]
  }, [fontes])

  const temCodigo = registros.some((r) => r.codigo)
  const temLote = registros.some((r) => r.lote)
  const temValidade = registros.some((r) => r.validade)

  const opcoesAgrupamento = useMemo(
    () => [
      ...(temCodigo ? [CHAVE.codigo] : []),
      CHAVE.nome,
      ...(temLote ? [CHAVE.lote] : []),
      ...(temValidade ? [CHAVE.validade] : []),
      ...dimensoes,
    ],
    [temCodigo, temLote, temValidade, dimensoes],
  )

  // mantém as chaves válidas (e ao menos 1 ativa) quando a estrutura muda
  const semDados = registros.length === 0
  useEffect(() => {
    setChaves((atual) => {
      if (semDados) return []
      const validas = atual.filter((c) => opcoesAgrupamento.includes(c))
      if (validas.length) return validas.length === atual.length ? atual : validas
      return temCodigo ? [CHAVE.codigo, CHAVE.nome] : [CHAVE.nome]
    })
  }, [opcoesAgrupamento, temCodigo, semDados])

  const filtrados = useMemo(() => filtrarRegistros(registros, filtros), [registros, filtros])
  const dados = useMemo<Linha[]>(
    () => (modo === 'agrupado' ? consolidar(filtrados, chaves, numericas) : filtrados),
    [modo, filtrados, chaves, numericas],
  )

  const opcoes: OpcoesColunas = { chaves, dimensoes, numericas, temCodigo, temLote, temValidade }
  const columns = useMemo(
    () => (modo === 'agrupado' ? colunasAgrupadas(opcoes) : colunasDetalhadas(opcoes)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modo, chaves, dimensoes, numericas, temCodigo, temLote, temValidade],
  )

  // ordenação padrão coerente com o modo
  useEffect(() => {
    setSorting([{ id: modo === 'agrupado' ? 'quantidadeTotal' : 'quantidade', desc: true }])
    setExpanded({})
  }, [modo])

  const table = useReactTable<Linha>({
    data: dados,
    columns,
    state: { sorting, globalFilter: busca, expanded },
    onSortingChange: setSorting,
    onGlobalFilterChange: setBusca,
    onExpandedChange: setExpanded,
    globalFilterFn: buscaGlobal,
    getRowId: (l) => (isAgrupada(l) ? `g:${l.groupKey}` : l.id),
    getRowCanExpand: (row) => isAgrupada(row.original) && row.original.subRows.length > 0,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: true,
    initialState: { pagination: { pageSize: 50 } },
  })

  // linhas da visão atual (filtro + busca + ordenação), sem paginação
  const visao = table.getPrePaginationRowModel().rows.map((r) => r.original)
  const totalQtd = visao.reduce((s, l) => s + (isAgrupada(l) ? l.quantidadeTotal : l.quantidade), 0)
  const totalMov = visao.reduce((s, l) => s + (isAgrupada(l) ? l.totalMovimentos : 1), 0)
  const ignoradas = fontes.reduce((s, f) => s + f.linhasIgnoradas, 0)

  const cfgExport = { modo, chaves, dimensoes, numericas, temCodigo, temLote, temValidade }
  const gerarExport = useCallback(
    (compacto: boolean) => montarExportacao(table.getPrePaginationRowModel().rows.map((r) => r.original), cfgExport, compacto),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, dados, busca, sorting, modo, chaves],
  )

  /* ---------------- render ---------------- */

  const vazio = fontes.length === 0

  return (
    <div
      className="min-h-svh"
      onDragOver={(e) => {
        e.preventDefault()
        setArrastando(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setArrastando(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setArrastando(false)
        if (e.dataTransfer.files.length) importarArquivos(e.dataTransfer.files)
      }}
    >
      {arrastando && (
        <div className="bg-primary/10 border-primary pointer-events-none fixed inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed text-lg font-medium">
          Solte as planilhas para importar
        </div>
      )}

      <header className="border-b">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sheet className="size-5" />
            <h1 className="font-semibold">quickTable</h1>
            <span className="text-muted-foreground hidden text-sm sm:inline">· consolidação de saídas e estoque</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground flex items-center gap-1 text-xs" title="Nenhum dado é enviado: o app bloqueia qualquer conexão externa e processa tudo neste navegador.">
              <ShieldCheck className="size-4" /> Seus dados não saem do navegador
            </span>
            {salvos > 0 && (
              <Button
                variant="ghost"
                size="sm"
                title="Apaga os ajustes de colunas lembrados neste navegador (contêm só nomes de colunas)"
                onClick={() => {
                  apagarTudo()
                  setSalvos(0)
                }}
              >
                <Trash2 /> Apagar ajustes salvos ({salvos})
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={alternarTema}
              aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
              title={tema === 'escuro' ? 'Tema claro' : 'Tema escuro'}
            >
              {tema === 'escuro' ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-4 px-4 py-4">
        <input
          ref={inputRef}
          type="file"
          accept={ACEITOS}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) importarArquivos(e.target.files)
            e.target.value = ''
          }}
        />

        {vazio ? (
          <Card className="mx-auto mt-8 max-w-2xl">
            <CardHeader>
              <CardTitle>Importe um relatório de saída, consumo ou estoque</CardTitle>
              <CardDescription>
                .xlsx, .xls ou .csv. O cabeçalho, as colunas e o separador são detectados automaticamente, mesmo com
                linhas de título, colunas renomeadas ou fora de ordem. Você pode importar vários arquivos de uma vez para
                consolidar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <button
                className="hover:bg-muted/50 flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-10 text-sm"
                onClick={() => inputRef.current?.click()}
                disabled={carregando}
              >
                {carregando ? <Loader2 className="size-6 animate-spin" /> : <Upload className="size-6" />}
                <span className="font-medium">Clique para escolher ou arraste os arquivos aqui</span>
              </button>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Ou teste com um exemplo:</span>
                {EXEMPLOS.map((e) => (
                  <Button key={e} variant="secondary" size="sm" onClick={() => carregarExemplo(e)} disabled={carregando}>
                    {e.endsWith('.csv') ? <FileText /> : <FileSpreadsheet />} {e}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Arquivos importados */}
            <div className="flex flex-wrap items-center gap-2">
              {fontes.map((f) => (
                <div key={f.id} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                  {f.arquivo.toLowerCase().endsWith('.csv') ? <FileText className="size-4" /> : <FileSpreadsheet className="size-4" />}
                  <span className="max-w-[16rem] truncate font-medium" title={f.arquivo}>
                    {f.arquivo}
                  </span>
                  {f.abas.length > 1 && (
                    <Select
                      value={f.aba}
                      onValueChange={(aba) => atualizarFonte(montarFonte(f.arquivo, brutos[f.id], aba, f.id))}
                    >
                      <SelectTrigger size="sm" className="h-6 px-2 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {f.abas.map((a) => (
                          <SelectItem key={a} value={a}>
                            {a}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Badge variant="outline">{formatarNumero(f.registros.length)} linhas</Badge>
                  {f.mappingSalvo ? (
                    <Badge variant="secondary" title="Mapeamento lembrado deste formato de relatório">lembrado</Badge>
                  ) : (
                    <Badge
                      variant={f.estrutura.confianca >= 0.7 ? 'secondary' : 'warning'}
                      title="Confiança da detecção automática"
                    >
                      {Math.round(f.estrutura.confianca * 100)}%
                    </Badge>
                  )}
                  {f.conferencia?.confere && (
                    <Badge
                      variant="secondary"
                      className="text-emerald-700 dark:text-emerald-400"
                      title={`A soma calculada (${formatarNumero(f.conferencia.calculado)}) bate com o total informado no próprio relatório.`}
                    >
                      <CheckCircle2 /> total confere
                    </Badge>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={() => remover(f.id)} aria-label={`Remover ${f.arquivo}`}>
                    <X />
                  </Button>
                </div>
              ))}
              <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()} disabled={carregando}>
                {carregando ? <Loader2 className="animate-spin" /> : <Upload />} Adicionar arquivos
              </Button>
            </div>

            {[
              ...fontes.flatMap((f) => [
                ...f.estrutura.avisos.map((a) => `${f.arquivo}: ${a}`),
                ...(f.quantidadesInvalidas
                  ? [`${f.arquivo}: ${f.quantidadesInvalidas} linha(s) com quantidade vazia ou ilegível entraram como 0. Confira no modo Detalhado ou em "Ajustar colunas".`]
                  : []),
                ...(f.conferencia && !f.conferencia.confere
                  ? [`${f.arquivo}: a soma calculada (${formatarNumero(f.conferencia.calculado)}) não bate com o total do relatório (${formatarNumero(f.conferencia.informado)}). Verifique a coluna de quantidade em "Ajustar colunas".`]
                  : []),
              ]),
              ...erros,
            ].map((a) => (
              <div key={a} className="border-warning/50 bg-warning/10 flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {a}
              </div>
            ))}

            {/* Resumo de totais */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Quantidade total', formatarNumero(totalQtd)],
                [modo === 'agrupado' ? 'Grupos' : 'Linhas', formatarNumero(visao.length)],
                ['Movimentos', formatarNumero(totalMov)],
                ['Linhas ignoradas', formatarNumero(ignoradas), 'Títulos, totais, rodapés e linhas sem dados'],
              ].map(([t, v, dica]) => (
                <Card key={t} className="gap-1 py-3" title={dica}>
                  <CardHeader className="px-4">
                    <CardDescription>{t}</CardDescription>
                  </CardHeader>
                  <CardContent className="px-4 text-2xl font-semibold tabular-nums">{v}</CardContent>
                </Card>
              ))}
            </div>

            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="bg-muted inline-flex rounded-md p-0.5" role="group" aria-label="Modo">
                {(['agrupado', 'detalhado'] as const).map((m) => (
                  <Button key={m} size="sm" variant={modo === m ? 'default' : 'ghost'} onClick={() => setModo(m)} aria-pressed={modo === m}>
                    {m === 'agrupado' ? 'Agrupado' : 'Detalhado'}
                  </Button>
                ))}
              </div>
              {modo === 'agrupado' && <AgruparPor opcoes={opcoesAgrupamento} ativas={chaves} onChange={setChaves} />}
              <FiltrosDimensoes dimensoes={opcoesAgrupamento} registros={registros} filtros={filtros} onChange={setFiltros} />
              <MappingDialog
                fontes={fontes}
                brutos={brutos}
                onAplicar={(id, m: SchemaMapping, lembrar) => {
                  const f = fontes.find((x) => x.id === id)!
                  if (lembrar) salvarMapping(f.estrutura.cabecalhos, m)
                  setSalvos(contarMappingsSalvos())
                  atualizarFonte({ ...reaplicarMapping(f, brutos[id], m), mappingSalvo: lembrar })
                }}
                onCabecalho={(id, linha) => atualizarFonte(redetectarComCabecalho(fontes.find((x) => x.id === id)!, brutos[id], linha))}
                onRestaurar={(id) => {
                  const f = fontes.find((x) => x.id === id)!
                  esquecerMapping(f.estrutura.cabecalhos)
                  setSalvos(contarMappingsSalvos())
                  atualizarFonte(montarFonte(f.arquivo, brutos[id], f.aba, f.id))
                }}
              />
              <div className="relative min-w-[200px] flex-1">
                <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" />
                <Input className="pl-8" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <Separator orientation="vertical" className="!h-6" />
              <Button variant="outline" onClick={() => baixar(gerarExport(false), 'xlsx', nomeArquivoExportacao(modo))} disabled={!visao.length}>
                <FileSpreadsheet /> .xlsx
              </Button>
              <Button variant="outline" onClick={() => baixar(gerarExport(false), 'csv', nomeArquivoExportacao(modo))} disabled={!visao.length}>
                <FileText /> .csv
              </Button>
              <QrDialog gerar={gerarExport} nomeArquivo={nomeArquivoExportacao(modo)} disabled={!visao.length} />
            </div>

            <FiltrosAtivos filtros={filtros} onChange={setFiltros} />

            <DataTable table={table} opcoes={opcoes} />
          </>
        )}
      </main>
    </div>
  )
}
