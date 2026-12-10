import { forwardRef, type ComponentProps, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTema } from '@/hooks/useTema'
import {
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ExpandedState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table'
import { AlertTriangle, CheckCircle2, Columns3, Download, Filter, Layers, Moon, Plus, QrCode, Settings2, Sparkles, SlidersHorizontal, Sun, FileSpreadsheet, ShieldCheck, Trash2, FileText, Loader2, Search, Sheet, Upload, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { buscaGlobal, colunasAgrupadas, colunasDetalhadas, colunasInternas, type Linha, type OpcoesColunas } from '@/components/columns'
import { FiltrosAtivos } from '@/components/Controles'
import { PainelVisao, type AbaPainel } from '@/components/PainelVisao'
import { DataTable } from '@/components/DataTable'
import { ListaMobile } from '@/components/ListaMobile'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useCelular } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { MappingDialog } from '@/components/MappingDialog'
import { Creditos, REPO } from '@/components/Creditos'
import { QrDialog } from '@/components/QrDialog'
import { canonicoDimensao, ehSomavel } from '@/lib/inference'
import { consolidar, filtrarRegistros, type FiltrosDimensao } from '@/lib/consolidate'
import { baixar, exportarColunas, nomeArquivoExportacao } from '@/lib/exporters'
import { lerArquivo, montarFonte, reaplicarMapping, redetectarComCabecalho } from '@/lib/importar'
import { apagarTudo, contarMappingsSalvos, esquecerMapping, salvarMapping } from '@/lib/mappingStore'
import { formatarNumero } from '@/lib/normalize'
import { CHAVE, isAgrupada, type FonteImportada, type PlanilhaBruta, type SchemaMapping } from '@/lib/types'

const EXEMPLOS = ['saidas-farmacia-nov.xlsx', 'consumo-almoxarifado-dez.csv']
// extensões + tipos MIME: ajuda o seletor de arquivos do Android/iOS a mostrar as planilhas
const ACEITOS = '.xlsx,.xls,.csv,.txt,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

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
  // colunas ocultas, lembradas separadamente para cada modo
  const [visibilidade, setVisibilidade] = useState<Record<Modo, VisibilityState>>({ agrupado: {}, detalhado: {} })
  const [painel, setPainel] = useState<{ aberto: boolean; aba: AbaPainel }>({ aberto: false, aba: 'agrupar' })
  const abrirPainel = (aba: AbaPainel) => setPainel({ aberto: true, aba })
  const inputRef = useRef<HTMLInputElement>(null)
  const celular = useCelular()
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

  // colunas das saídas dentro de cada grupo: mesma escolha do modo Detalhado
  const todasInternas = useMemo(
    () => colunasInternas(opcoes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dimensoes, numericas, temCodigo, temLote, temValidade],
  )
  const internas = todasInternas.filter(
    (c) => visibilidade.detalhado[c.id] !== false && !(c.id.startsWith('d:') && chaves.includes(c.id.slice(2))),
  )

  // ordenação padrão coerente com o modo
  useEffect(() => {
    setSorting([{ id: modo === 'agrupado' ? 'quantidadeTotal' : 'quantidade', desc: true }])
    setExpanded({})
  }, [modo])

  const table = useReactTable<Linha>({
    data: dados,
    columns,
    state: { sorting, globalFilter: busca, expanded, columnVisibility: visibilidade[modo] },
    onSortingChange: setSorting,
    onColumnVisibilityChange: (u) =>
      setVisibilidade((v) => ({ ...v, [modo]: typeof u === 'function' ? u(v[modo]) : u })),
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

  // exporta exatamente o que está na tela: colunas visíveis, na ordem, com filtro, busca e ordenação
  const gerarExport = useCallback(
    (compacto: boolean) => {
      const rows = table.getPrePaginationRowModel().rows
      const cols = table
        .getVisibleLeafColumns()
        .filter((c) => c.id !== 'expandir')
        .map((c) => ({
          rotulo: c.columnDef.meta?.rotulo ?? c.id,
          essencial: c.columnDef.meta?.essencial,
          valor: (i: number) => rows[i].getValue(c.id),
        }))
      return exportarColunas(cols, rows.length, compacto)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, dados, busca, sorting, modo, chaves, visibilidade],
  )

  /* ---------------- render ---------------- */

  const vazio = fontes.length === 0
  const nomeExport = nomeArquivoExportacao(modo)
  const exportar = (f: 'xlsx' | 'csv') => baixar(gerarExport(false), f, nomeExport)
  const ativosFiltro = Object.values(filtros).filter((v) => v.length).length
  const ocultas = Object.values(visibilidade[modo]).filter((v) => v === false).length

  const mapping = (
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
      trigger={
        <Button variant="ghost" size="sm" className="text-muted-foreground h-8 shrink-0" title="Conferir qual coluna do arquivo é código, nome, quantidade…">
          <Settings2 /> Mapeamento
        </Button>
      }
    />
  )

  const seletorModo = (
    <div className="bg-muted grid grid-cols-2 rounded-lg p-1 md:inline-grid" role="group" aria-label="Modo">
      {(['agrupado', 'detalhado'] as const).map((m) => (
        <Button
          key={m}
          size="sm"
          variant={modo === m ? 'default' : 'ghost'}
          className={cn('h-9 md:h-8', modo !== m && 'text-muted-foreground')}
          onClick={() => setModo(m)}
          aria-pressed={modo === m}
        >
          {m === 'agrupado' ? 'Agrupado' : 'Detalhado'}
        </Button>
      ))}
    </div>
  )

  const campoBusca = (
    <div className="relative min-w-[200px] flex-1">
      <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        className="h-10 rounded-lg pl-9 md:h-9"
        placeholder="Buscar medicamento, lote, unidade…"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
    </div>
  )

  return (
    <div
      className="flex min-h-svh flex-col"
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

      {/* Cabeçalho fixo, com área segura do iPhone */}
      <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className={cn(CONTAINER, 'flex h-14 items-center justify-between gap-3')}>
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-lg">
              <Sheet className="size-4" />
            </span>
            <div className="min-w-0 leading-tight">
              <h1 className="font-semibold">quickTable</h1>
              <p className="text-muted-foreground hidden truncate text-xs sm:block">Consolidação de saídas e estoque</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span
              className="text-muted-foreground hidden items-center gap-1.5 text-xs lg:flex"
              title="Nenhum dado é enviado: o app bloqueia qualquer conexão externa e processa tudo neste navegador."
            >
              <ShieldCheck className="size-4 text-emerald-600" /> Seus dados não saem do navegador
            </span>
            <ShieldCheck className="size-5 text-emerald-600 lg:hidden" aria-label="Seus dados não saem do navegador" />
            {salvos > 0 && (
              <Button
                variant="ghost"
                size={celular ? 'icon' : 'sm'}
                title="Apaga os ajustes de colunas lembrados neste navegador (contêm só nomes de colunas)"
                aria-label={`Apagar ajustes salvos (${salvos})`}
                onClick={() => {
                  apagarTudo()
                  setSalvos(0)
                }}
              >
                <Trash2 /> {!celular && `Apagar ajustes salvos (${salvos})`}
              </Button>
            )}
            {!vazio && (
              <Button
                size={celular ? 'icon' : 'sm'}
                onClick={() => inputRef.current?.click()}
                disabled={carregando}
                aria-label="Adicionar arquivos"
                className="rounded-full md:rounded-md"
              >
                {carregando ? <Loader2 className="animate-spin" /> : <Plus />} {!celular && 'Adicionar arquivos'}
              </Button>
            )}
            <Button
              variant="ghost"
              size={celular ? 'icon' : 'icon-sm'}
              onClick={alternarTema}
              aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
              title={tema === 'escuro' ? 'Tema claro' : 'Tema escuro'}
            >
              {tema === 'escuro' ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>

      <main className={cn(CONTAINER, 'flex-1 space-y-4 py-4', !vazio && 'pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8')}>
        {vazio ? (
          <section className="mx-auto flex max-w-2xl flex-col gap-7 pt-6 md:pt-14">
            <div className="space-y-3 text-center">
              <a
                href={REPO}
                target="_blank"
                rel="noreferrer"
                className="bg-card text-muted-foreground hover:text-foreground mx-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs shadow-xs transition-colors"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" /> Open source · grátis · sem cadastro
              </a>
              <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-4xl">
                Consolide relatórios de saída em segundos
              </h2>
              <p className="text-muted-foreground text-balance">
                .xlsx, .xls ou .csv. O cabeçalho, as colunas e o separador são detectados sozinhos, mesmo com títulos,
                colunas renomeadas ou fora de ordem.
              </p>
            </div>
            <button
              className="bg-card hover:bg-muted/50 active:bg-muted flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-10 text-sm transition-colors md:p-14"
              onClick={() => inputRef.current?.click()}
              disabled={carregando}
            >
              <span className="bg-primary text-primary-foreground grid size-12 place-items-center rounded-full">
                {carregando ? <Loader2 className="size-6 animate-spin" /> : <Upload className="size-6" />}
              </span>
              <span className="text-base font-medium">{celular ? 'Toque para escolher as planilhas' : 'Clique para escolher ou arraste os arquivos aqui'}</span>
              <span className="text-muted-foreground text-xs">Você pode selecionar vários arquivos para consolidar juntos</span>
            </button>
            <div className="space-y-2">
              <p className="text-muted-foreground text-center text-sm">Ou teste com um exemplo fictício</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {EXEMPLOS.map((e) => (
                  <Button key={e} variant="outline" className="h-11 justify-start" onClick={() => carregarExemplo(e)} disabled={carregando}>
                    {e.endsWith('.csv') ? <FileText /> : <FileSpreadsheet />} <span className="truncate">{e}</span>
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-xs">
              <ShieldCheck className="size-4 text-emerald-600" /> Tudo é processado neste aparelho. Nada é enviado.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              {[
                [Sparkles, 'Entende o relatório', 'Acha o cabeçalho e o papel de cada coluna sozinho.'],
                [Layers, 'Consolida e confere', 'Soma por medicamento, lote ou unidade e bate com o total.'],
                [QrCode, 'Leva para o celular', 'Exporta em .xlsx ou .csv, ou baixa no celular por QR Code.'],
              ].map(([Icone, t, d]) => {
                const I = Icone as typeof Sparkles
                return (
                  <div key={t as string} className="bg-card/60 space-y-1.5 rounded-xl border p-4">
                    <I className="text-muted-foreground size-4" />
                    <p className="text-sm font-medium">{t as string}</p>
                    <p className="text-muted-foreground text-xs leading-relaxed">{d as string}</p>
                  </div>
                )
              })}
            </div>
            <Creditos className="border-t pt-6 pb-4" />
          </section>
        ) : (
          <>
            {/* Arquivos importados: rolagem horizontal no celular */}
            <div className="-mx-3 flex snap-x scroll-px-3 items-center gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {fontes.map((f) => (
                <div key={f.id} className="bg-card flex shrink-0 snap-start items-center gap-1.5 rounded-lg border py-1 pr-1 pl-2.5 text-sm">
                  {f.arquivo.toLowerCase().endsWith('.csv') ? <FileText className="size-4" /> : <FileSpreadsheet className="size-4" />}
                  <span className="max-w-[10rem] truncate font-medium sm:max-w-[16rem]" title={f.arquivo}>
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
              {mapping}
            </div>

            {[
              ...fontes.flatMap((f) => [
                ...f.estrutura.avisos.map((a) => `${f.arquivo}: ${a}`),
                ...(f.quantidadesInvalidas
                  ? [`${f.arquivo}: ${f.quantidadesInvalidas} linha(s) com quantidade vazia ou ilegível entraram como 0. Confira no modo Detalhado ou em "Mapeamento".`]
                  : []),
                ...(f.conferencia && !f.conferencia.confere
                  ? [`${f.arquivo}: a soma calculada (${formatarNumero(f.conferencia.calculado)}) não bate com o total do relatório (${formatarNumero(f.conferencia.informado)}). Verifique a coluna de quantidade em "Mapeamento".`]
                  : []),
              ]),
              ...erros,
            ].map((a) => (
              <div key={a} className="border-warning/50 bg-warning/10 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {a}
              </div>
            ))}

            {/* Resumo de totais */}
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
              {[
                ['Quantidade total', formatarNumero(totalQtd)],
                [modo === 'agrupado' ? 'Grupos' : 'Linhas', formatarNumero(visao.length)],
                ['Movimentos', formatarNumero(totalMov)],
                ['Linhas ignoradas', formatarNumero(ignoradas), 'Títulos, totais, rodapés e linhas sem dados'],
              ].map(([t, v, dica], i) => (
                <Card key={t} className={cn('gap-0.5 py-3 shadow-xs md:gap-1', i === 0 && 'bg-primary text-primary-foreground')} title={dica}>
                  <CardHeader className="px-3 md:px-4">
                    <CardDescription className={cn('text-xs md:text-sm', i === 0 && 'text-primary-foreground/70')}>{t}</CardDescription>
                  </CardHeader>
                  <CardContent className="px-3 text-xl font-semibold tabular-nums md:px-4 md:text-2xl">{v}</CardContent>
                </Card>
              ))}
            </div>

            {/* Barra de ferramentas fixa abaixo do cabeçalho */}
            <div className="bg-background/90 supports-[backdrop-filter]:bg-background/75 sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-3 space-y-2 border-b px-3 py-2 backdrop-blur-md sm:-mx-6 sm:px-6 md:mx-0 md:flex md:flex-wrap md:items-center md:gap-2 md:space-y-0 md:rounded-lg md:border md:px-2 2xl:-mx-0">
              {celular ? (
                <>
                  <div className="flex gap-2">
                    {campoBusca}
                    <Button variant="outline" size="icon" className="size-10 shrink-0" onClick={() => abrirPainel('agrupar')} aria-label="Personalizar visão">
                      <SlidersHorizontal />
                    </Button>
                  </div>
                  {seletorModo}
                </>
              ) : (
                <>
                  {seletorModo}
                  <Button variant="outline" onClick={() => abrirPainel('agrupar')} disabled={modo !== 'agrupado'}>
                    <Layers /> Agrupar
                    {modo === 'agrupado' && <Badge variant="secondary" className="h-5 px-1.5">{chaves.length}</Badge>}
                  </Button>
                  <Button variant="outline" onClick={() => abrirPainel('filtros')}>
                    <Filter /> Filtros
                    {ativosFiltro > 0 && <Badge className="h-5 px-1.5">{ativosFiltro}</Badge>}
                  </Button>
                  <Button variant="outline" onClick={() => abrirPainel('colunas')}>
                    <Columns3 /> Colunas
                    {ocultas > 0 && <Badge variant="secondary" className="h-5 px-1.5">-{ocultas}</Badge>}
                  </Button>
                  {campoBusca}
                  <Separator orientation="vertical" className="!h-6" />
                  <Button variant="outline" onClick={() => exportar('xlsx')} disabled={!visao.length}>
                    <FileSpreadsheet /> .xlsx
                  </Button>
                  <Button variant="outline" onClick={() => exportar('csv')} disabled={!visao.length}>
                    <FileText /> .csv
                  </Button>
                  <QrDialog gerar={gerarExport} nomeArquivo={nomeExport} disabled={!visao.length} />
                </>
              )}
            </div>

            <FiltrosAtivos filtros={filtros} onChange={setFiltros} />

            <PainelVisao
              aberto={painel.aberto}
              onOpenChange={(aberto) => setPainel((p) => ({ ...p, aberto }))}
              aba={painel.aba}
              onAba={(aba) => setPainel((p) => ({ ...p, aba }))}
              modo={modo}
              onModo={setModo}
              opcoes={opcoesAgrupamento}
              chaves={chaves}
              onChaves={setChaves}
              registros={registros}
              filtros={filtros}
              onFiltros={setFiltros}
              table={table}
              internas={todasInternas}
              visInterna={visibilidade.detalhado}
              onVisInterna={(v) => setVisibilidade((x) => ({ ...x, detalhado: v }))}
              resumo={`${formatarNumero(visao.length)} ${modo === 'agrupado' ? 'grupos' : 'linhas'} · ${formatarNumero(totalQtd)} unidades`}
            />

            {celular ? <ListaMobile table={table} opcoes={opcoes} internas={internas} /> : <DataTable table={table} opcoes={opcoes} internas={internas} />}

            <Creditos className="pt-8 pb-2" />

            {/* Barra de ações inferior, estilo app nativo */}
            {celular && (
              <nav
                className="bg-background/90 supports-[backdrop-filter]:bg-background/75 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
                aria-label="Ações"
              >
                <div className="grid grid-cols-5">
                  <BotaoBarra
                    icone={<Layers />}
                    rotulo="Agrupar"
                    onClick={() => abrirPainel('agrupar')}
                    contador={modo === 'agrupado' ? chaves.length : undefined}
                  />
                  <BotaoBarra icone={<Filter />} rotulo="Filtros" onClick={() => abrirPainel('filtros')} contador={ativosFiltro || undefined} />
                  <BotaoBarra icone={<Columns3 />} rotulo="Colunas" onClick={() => abrirPainel('colunas')} contador={ocultas ? -ocultas : undefined} />
                  <Popover>
                    <PopoverTrigger asChild>
                      <BotaoBarra icone={<Download />} rotulo="Exportar" disabled={!visao.length} />
                    </PopoverTrigger>
                    <PopoverContent side="top" align="end" className="grid w-56 gap-1 p-2">
                      <Button variant="ghost" className="h-11 justify-start" onClick={() => exportar('xlsx')}>
                        <FileSpreadsheet /> Baixar .xlsx
                      </Button>
                      <Button variant="ghost" className="h-11 justify-start" onClick={() => exportar('csv')}>
                        <FileText /> Baixar .csv
                      </Button>
                    </PopoverContent>
                  </Popover>
                  <QrDialog
                    gerar={gerarExport}
                    nomeArquivo={nomeExport}
                    disabled={!visao.length}
                    trigger={<BotaoBarra icone={<QrCode />} rotulo="QR Code" disabled={!visao.length} />}
                  />
                </div>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  )
}

const CONTAINER = 'mx-auto w-full max-w-[1920px] px-3 sm:px-6 2xl:px-10'

/** Botão da barra inferior: ícone em cima, rótulo embaixo, área de toque de 56px. */
const BotaoBarra = forwardRef<
  HTMLButtonElement,
  ComponentProps<'button'> & { icone: ReactNode; rotulo: string; contador?: number }
>(function BotaoBarra({ icone, rotulo, contador, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        'text-muted-foreground active:text-foreground active:bg-muted/60 relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors disabled:opacity-40 [&_svg]:size-5',
        className,
      )}
      {...props}
    >
      {icone}
      {rotulo}
      {contador !== undefined && (
        <span className="bg-primary text-primary-foreground absolute top-1.5 left-1/2 ml-2 grid min-w-4 place-items-center rounded-full px-1 text-[10px] leading-4">
          {contador}
        </span>
      )}
    </button>
  )
})
