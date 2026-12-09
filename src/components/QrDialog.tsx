import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { AlertTriangle, Copy, ExternalLink, QrCode } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DadosExportacao } from '@/lib/exporters'
import { avaliarTamanho, codificarPayload, LIMITE_MAXIMO, LIMITE_SEGURO, montarUrlExport, urlBase } from '@/lib/qr'

interface Props {
  /** gera os dados da visão atual; compacto = só colunas essenciais */
  gerar: (compacto: boolean) => DadosExportacao
  nomeArquivo: string
  disabled?: boolean
  trigger?: ReactNode
}

export function QrDialog({ gerar, nomeArquivo, disabled, trigger }: Props) {
  const [aberto, setAberto] = useState(false)
  const [formato, setFormato] = useState<'xlsx' | 'csv'>('xlsx')
  const [compacto, setCompacto] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const { url, linhas } = useMemo(() => {
    if (!aberto) return { url: '', linhas: 0 }
    const d = gerar(compacto)
    return { url: montarUrlExport(urlBase(), codificarPayload(d, nomeArquivo), formato), linhas: d.linhas.length }
  }, [aberto, gerar, compacto, formato, nomeArquivo])

  const nivel = avaliarTamanho(url)
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname)
  const pct = Math.min(100, (url.length / LIMITE_MAXIMO) * 100)

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {trigger ?? (
        <Button variant="outline" disabled={disabled}>
          <QrCode /> QR Code
        </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Baixar no celular</DialogTitle>
          <DialogDescription>
            Aponte a câmera para o QR Code. A página abre no celular e inicia o download com os dados da visão atual (
            {linhas} linha(s)). Nada é enviado a servidores: os dados viajam dentro do link.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-4">
          <Select value={formato} onValueChange={(v) => setFormato(v as 'xlsx' | 'csv')}>
            <SelectTrigger size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="xlsx">.xlsx</SelectItem>
              <SelectItem value="csv">.csv</SelectItem>
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={compacto} onCheckedChange={(v) => setCompacto(v === true)} />
            Só colunas essenciais (QR menor)
          </label>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span>Tamanho do link</span>
            <span className="tabular-nums">
              {url.length} / {LIMITE_SEGURO} caracteres recomendados
            </span>
          </div>
          <div className="bg-muted h-2 overflow-hidden rounded">
            <div
              className={
                nivel === 'ok' ? 'h-full bg-emerald-500' : nivel === 'alerta' ? 'bg-warning h-full' : 'bg-destructive h-full'
              }
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {nivel === 'excedido' ? (
          <div className="border-destructive/40 bg-destructive/5 text-destructive flex gap-2 rounded-md border p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>
              Dados demais para um QR Code ({url.length} caracteres; máximo {LIMITE_MAXIMO}). Filtre ou agrupe mais
              (ex.: só por Nome), marque “Só colunas essenciais”, ou use o download direto (.xlsx / .csv).
            </p>
          </div>
        ) : (
          <>
            {nivel === 'alerta' && (
              <div className="border-warning/50 bg-warning/10 flex gap-2 rounded-md border p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>QR Code denso: algumas câmeras podem ter dificuldade. Aproxime o celular ou reduza os dados.</p>
              </div>
            )}
            <div className="flex justify-center rounded-md bg-white p-4">
              <QRCodeSVG value={url} size={nivel === 'ok' ? 256 : 320} level={nivel === 'ok' ? 'M' : 'L'} marginSize={2} />
            </div>
          </>
        )}

        {local && (
          <p className="text-muted-foreground text-xs">
            <Badge variant="warning">atenção</Badge> Você está em um endereço local ({window.location.hostname}); o celular
            só abrirá o link se estiver na mesma rede. No GitHub Pages funciona de qualquer lugar.
          </p>
        )}

        {nivel !== 'excedido' && (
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
        )}
      </DialogContent>
    </Dialog>
  )
}
