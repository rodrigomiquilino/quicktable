import { useEffect, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, ArrowRight, Copy, ExternalLink, Film, Link2, Loader2, Lock, Pause, Play, QrCode, ShieldCheck, Smartphone } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DadosExportacao } from '@/lib/exporters'
import { formatarNumero } from '@/lib/normalize'
import { avaliarTamanho, empacotar, montarUrlCompacta, urlBase } from '@/lib/qr'
import { enviar, montarUrlCurta, VALIDADE_HORAS } from '@/lib/linkCurto'
import { gerarQuadros } from '@/lib/transfer'
import { cn } from '@/lib/utils'

interface Props {
  /** gera os dados da visão atual; compacto = só colunas essenciais */
  gerar: (compacto: boolean) => DadosExportacao
  nomeArquivo: string
  disabled?: boolean
  trigger?: ReactNode
}

type Modo = 'link' | 'sequencia' | 'curto'

const VELOCIDADES = { lenta: 3, normal: 5, rapida: 8 } as const
const DENSIDADES = { leve: 450, media: 700, densa: 1000 } as const

/** QR único (link) para dados pequenos; sequência animada para qualquer tamanho. */
export function QrDialog({ gerar, nomeArquivo, disabled, trigger }: Props) {
  const [aberto, setAberto] = useState(false)
  const [formato, setFormato] = useState<'xlsx' | 'csv'>('xlsx')
  // null = automático: usa todas as colunas se couber num QR só; senão, só as essenciais
  const [compacto, setCompacto] = useState<boolean | null>(null)
  const [escolha, setEscolha] = useState<Modo | null>(null)
  const [res, setRes] = useState<{ url: string; dados: DadosExportacao; compacto: boolean } | null>(null)

  useEffect(() => {
    if (!aberto) return
    let vivo = true
    const montar = async (c: boolean) => {
      const d = gerar(c)
      return { dados: d, compacto: c, url: montarUrlCompacta(urlBase(), await empacotar(d), formato) }
    }
    ;(async () => {
      let r = await montar(compacto ?? false)
      if (compacto === null && avaliarTamanho(r.url) !== 'ok') {
        const menor = await montar(true)
        // só troca se assim couber num QR só; se não couber de jeito nenhum, a sequência leva tudo
        if (avaliarTamanho(menor.url) === 'ok') r = menor
      }
      if (vivo) setRes(r)
    })()
    return () => {
      vivo = false
    }
  }, [aberto, gerar, compacto, formato])

  const dados = res?.dados ?? null
  const url = res?.url ?? ''
  const cabeEmUm = !!res && avaliarTamanho(url) === 'ok'
  // automático: link quando cabe com folga; senão, sequência
  const modo: Modo = escolha ?? (cabeEmUm || !res ? 'link' : 'sequencia')
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname)

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v)
        if (!v) {
          setEscolha(null)
          setRes(null)
          setCompacto(null)
        }
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" disabled={disabled}>
            <QrCode /> QR Code
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Levar para o celular</DialogTitle>
          <DialogDescription>
            {formatarNumero(dados?.linhas.length ?? 0)} linha(s) da visão atual.{' '}
            {modo === 'curto'
              ? 'Os dados saem daqui só criptografados, e a chave fica no QR Code.'
              : 'Os dados vão direto da tela para a câmera: nada passa por servidor.'}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-muted grid grid-cols-3 rounded-lg p-1" role="tablist">
          {(
            [
              ['link', Link2, 'QR único'],
              ['sequencia', Film, 'Sequência'],
              ['curto', Lock, 'Link curto'],
            ] as const
          ).map(([m, Icone, rotulo]) => (
            <Button
              key={m}
              role="tab"
              size="sm"
              aria-selected={modo === m}
              variant={modo === m ? 'default' : 'ghost'}
              className={cn('h-9', modo !== m && 'text-muted-foreground')}
              onClick={() => setEscolha(m)}
            >
              <Icone /> {rotulo}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Select value={formato} onValueChange={(v) => setFormato(v as 'xlsx' | 'csv')}>
            <SelectTrigger size="sm" className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="xlsx">.xlsx</SelectItem>
              <SelectItem value="csv">.csv</SelectItem>
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={res?.compacto ?? false} onCheckedChange={(v) => setCompacto(v === true)} />
            Só colunas essenciais
            {compacto === null && res?.compacto && <span className="text-muted-foreground text-xs">(automático, para caber)</span>}
          </label>
        </div>

        {modo === 'link' ? (
          <QrLink url={url} cabeEmUm={cabeEmUm} onSequencia={() => setEscolha('sequencia')} onCurto={() => setEscolha('curto')} />
        ) : modo === 'curto' ? (
          <QrCurto gerar={() => gerar(compacto ?? false)} formato={formato} />
        ) : (
          dados && <QrSequencia dados={dados} nome={nomeArquivo} formato={formato} />
        )}

        {local && (
          <p className="text-muted-foreground text-xs">
            <Badge variant="warning">atenção</Badge> Endereço local ({window.location.hostname}): o celular só abre se
            estiver na mesma rede. No GitHub Pages funciona de qualquer lugar.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}

function QrLink({ url, cabeEmUm, onSequencia, onCurto }: { url: string; cabeEmUm: boolean; onSequencia: () => void; onCurto: () => void }) {
  const nivel = avaliarTamanho(url)
  if (!url) return <p className="text-muted-foreground py-10 text-center text-sm">Preparando…</p>
  if (nivel === 'excedido')
    return (
      <div className="bg-muted/50 space-y-3 rounded-xl border p-4 text-sm">
        <p>
          Estes dados não cabem num QR Code só. Use a <b>sequência</b> (o celular lê vários QR Codes seguidos, sem sair do
          aparelho) ou um <b>link curto</b> criptografado.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button onClick={onSequencia}>
            <Film /> Usar sequência
          </Button>
          <Button variant="outline" onClick={onCurto}>
            <Lock /> Gerar link curto
          </Button>
        </div>
      </div>
    )
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">Aponte a câmera do celular: o link abre e o download começa sozinho.</p>
      <div className="mx-auto w-full max-w-[18rem] rounded-xl bg-white p-3">
        <QRCodeSVG value={url} level={cabeEmUm ? 'M' : 'L'} marginSize={1} className="h-auto w-full" />
      </div>
      {!cabeEmUm && (
        <p className="text-muted-foreground text-xs">
          QR denso: se a câmera tiver dificuldade, use a{' '}
          <button className="underline" onClick={onSequencia}>
            sequência
          </button>
          .
        </p>
      )}
      <BotoesLink url={url} />
    </div>
  )
}

function QrSequencia({ dados, nome, formato }: { dados: DadosExportacao; nome: string; formato: 'xlsx' | 'csv' }) {
  const [passo, setPasso] = useState<1 | 2>(1)
  const [velocidade, setVelocidade] = useState<keyof typeof VELOCIDADES>('normal')
  const [densidade, setDensidade] = useState<keyof typeof DENSIDADES>('media')
  const [quadros, setQuadros] = useState<string[]>([])
  const [atual, setAtual] = useState(0)
  const [pausado, setPausado] = useState(false)

  useEffect(() => {
    let vivo = true
    gerarQuadros(dados, nome, DENSIDADES[densidade]).then((q) => {
      if (!vivo) return
      setQuadros(q)
      setAtual(0)
    })
    return () => {
      vivo = false
    }
  }, [dados, nome, densidade])

  useEffect(() => {
    if (passo !== 2 || pausado || quadros.length < 2) return
    const t = setInterval(() => setAtual((a) => (a + 1) % quadros.length), 1000 / VELOCIDADES[velocidade])
    return () => clearInterval(t)
  }, [passo, pausado, quadros.length, velocidade])

  const segundos = Math.ceil(quadros.length / VELOCIDADES[velocidade])

  if (passo === 1)
    return (
      <div className="space-y-3">
        <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
          <li>
            No celular, leia este QR Code para abrir o <b className="text-foreground">receptor</b> e toque em “Abrir câmera”.
          </li>
          <li>Depois, avance para mostrar a sequência e aponte a câmera para ela.</li>
        </ol>
        <div className="mx-auto w-full max-w-[14rem] rounded-xl bg-white p-3">
          <QRCodeSVG value={`${urlBase()}#/receber?f=${formato}`} level="M" marginSize={1} className="h-auto w-full" />
        </div>
        <Button className="w-full" onClick={() => setPasso(2)} disabled={!quadros.length}>
          <Smartphone /> Celular pronto, mostrar sequência <ArrowRight />
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          {quadros.length ? `${quadros.length} quadros · cerca de ${segundos}s por volta` : 'Preparando…'}
        </p>
      </div>
    )

  return (
    <div className="space-y-3">
      <div className="mx-auto w-full max-w-[min(26rem,52svh)] rounded-xl bg-white p-2 sm:p-3">
        {quadros[atual] && <QRCodeSVG value={quadros[atual]} level="L" marginSize={2} className="h-auto w-full" />}
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span>
            Quadro {atual + 1} de {quadros.length}
          </span>
          <span className="text-muted-foreground">~{segundos}s por volta · repete até o celular completar</span>
        </div>
        <div className="bg-muted h-1.5 overflow-hidden rounded-full">
          <div className="bg-primary h-full" style={{ width: `${((atual + 1) / Math.max(1, quadros.length)) * 100}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => setPasso(1)}>
          <ArrowLeft /> Voltar
        </Button>
        <Button variant="outline" size="sm" onClick={() => setPausado((p) => !p)}>
          {pausado ? <Play /> : <Pause />} {pausado ? 'Continuar' : 'Pausar'}
        </Button>
        <Select value={velocidade} onValueChange={(v) => setVelocidade(v as keyof typeof VELOCIDADES)}>
          <SelectTrigger size="sm" className="w-full" aria-label="Velocidade">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="lenta">Velocidade: lenta</SelectItem>
            <SelectItem value="normal">Velocidade: normal</SelectItem>
            <SelectItem value="rapida">Velocidade: rápida</SelectItem>
          </SelectContent>
        </Select>
        <Select value={densidade} onValueChange={(v) => setDensidade(v as keyof typeof DENSIDADES)}>
          <SelectTrigger size="sm" className="w-full" aria-label="Densidade do QR">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="leve">QR leve</SelectItem>
            <SelectItem value="media">QR médio</SelectItem>
            <SelectItem value="densa">QR denso</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-muted-foreground text-xs">
        Se a câmera não estiver captando, use “Lenta” e “QR leve”. Se estiver indo bem, “Rápida” e “QR denso” terminam
        mais rápido.
      </p>
    </div>
  )
}

/** Link curto: só com o clique do usuário os dados (cifrados) saem do navegador. */
function QrCurto({ gerar, formato }: { gerar: () => DadosExportacao; formato: 'xlsx' | 'csv' }) {
  const [estado, setEstado] = useState<
    { s: 'inicio' } | { s: 'enviando' } | { s: 'pronto'; url: string; expira: Date; formato: string } | { s: 'erro'; msg: string }
  >({ s: 'inicio' })

  const gerarLink = async () => {
    setEstado({ s: 'enviando' })
    try {
      const { id, segredo, expira } = await enviar(gerar())
      setEstado({ s: 'pronto', url: montarUrlCurta(urlBase(), id, segredo, formato), expira, formato })
    } catch (e) {
      setEstado({ s: 'erro', msg: e instanceof Error ? e.message : String(e) })
    }
  }

  // se o formato mudou depois de gerar, o link pronto deixa de valer
  if (estado.s === 'pronto' && estado.formato === formato)
    return (
      <div className="space-y-3">
        <div className="mx-auto w-full max-w-[16rem] rounded-xl bg-white p-3">
          <QRCodeSVG value={estado.url} level="M" marginSize={1} className="h-auto w-full" />
        </div>
        <p className="text-muted-foreground text-center text-xs">
          Vale até {estado.expira.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Depois disso o arquivo
          cifrado é apagado sozinho.
        </p>
        <div className="flex justify-center">
          <BotoesLink url={estado.url} />
        </div>
      </div>
    )
  return (
    <div className="space-y-3">
      <div className="bg-muted/40 space-y-2 rounded-xl border p-4 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <ShieldCheck className="size-4 text-emerald-600" /> Como funciona
        </p>
        <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-xs leading-relaxed">
          <li>Os dados são criptografados aqui, neste navegador (AES-256), com uma chave nova.</li>
          <li>
            Só o arquivo cifrado vai para o <b className="text-foreground">ntfy.sh</b>, um serviço open source que o apaga em até{' '}
            {VALIDADE_HORAS} horas.
          </li>
          <li>A chave vai só no QR Code. Sem ela, o arquivo guardado é ilegível.</li>
        </ol>
        <p className="text-muted-foreground text-xs">
          Diferente do QR único e da sequência, aqui os dados saem do aparelho, ainda que cifrados. Use se preferir um QR
          pequeno e rápido de ler.
        </p>
      </div>
      {estado.s === 'erro' && <p className="text-destructive text-sm">{estado.msg}</p>}
      <Button className="w-full" onClick={gerarLink} disabled={estado.s === 'enviando'}>
        {estado.s === 'enviando' ? <Loader2 className="animate-spin" /> : <Lock />}
        {estado.s === 'enviando' ? 'Criptografando e enviando…' : 'Criptografar e gerar link curto'}
      </Button>
    </div>
  )
}

function BotoesLink({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          await navigator.clipboard.writeText(url)
          setCopiado(true)
          setTimeout(() => setCopiado(false), 1500)
        }}
      >
        <Copy /> {copiado ? 'Copiado!' : 'Copiar link'}
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <a href={url} target="_blank" rel="noreferrer">
          <ExternalLink /> Abrir aqui
        </a>
      </Button>
    </div>
  )
}
