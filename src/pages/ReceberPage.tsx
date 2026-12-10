import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Loader2, RotateCcw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PaginaMovel } from '@/components/PaginaMovel'
import { ResultadoDownload } from '@/components/ResultadoDownload'
import type { DadosExportacao } from '@/lib/exporters'
import { lerParametrosHash } from '@/lib/qr'
import { Receptor, lerQuadro } from '@/lib/transfer'

type Detector = (fonte: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>

/** Usa o leitor nativo do navegador (Android/Chrome) ou, se não houver, o jsQR (iPhone). */
async function criarDetector(): Promise<Detector> {
  const BD = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
  if (BD) {
    try {
      const d = new BD({ formats: ['qr_code'] })
      return async (video) => (await d.detect(video))[0]?.rawValue ?? null
    } catch {
      /* cai para o jsQR */
    }
  }
  const { default: jsQR } = await import('jsqr')
  return async (video, canvas) => {
    const escala = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight))
    const w = Math.round(video.videoWidth * escala)
    const h = Math.round(video.videoHeight * escala)
    if (!w || !h) return null
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(video, 0, 0, w, h)
    return jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

/**
 * Rota #/receber: recebe uma planilha grande pela sequência animada de QR Codes
 * exibida no computador. Os quadros podem chegar em qualquer ordem; o loop repete os que faltarem.
 */
export default function ReceberPage({ hash }: { hash: string }) {
  const formato = lerParametrosHash(hash).f === 'csv' ? 'csv' : 'xlsx'
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const receptor = useRef(new Receptor())
  const [estado, setEstado] = useState<'parado' | 'lendo' | 'montando' | 'pronto' | 'erro'>('parado')
  const [progresso, setProgresso] = useState({ recebidos: 0, total: 0 })
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<{ dados: DadosExportacao; nome: string } | null>(null)

  const parar = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  useEffect(() => parar, [parar])

  const iniciar = async () => {
    setErro('')
    receptor.current = new Receptor()
    setProgresso({ recebidos: 0, total: 0 })
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      const video = videoRef.current!
      video.srcObject = stream
      await video.play()
      setEstado('lendo')
      const detectar = await criarDetector()
      let ultimo = ''
      const loop = async () => {
        if (!streamRef.current) return
        try {
          const texto = await detectar(video, canvasRef.current!)
          if (texto && texto !== ultimo) {
            ultimo = texto
            const q = lerQuadro(texto)
            if (q && receptor.current.adicionar(q)) {
              setProgresso({ recebidos: receptor.current.recebidos, total: receptor.current.n })
              if ('vibrate' in navigator) navigator.vibrate?.(8)
              if (receptor.current.completo) {
                parar()
                setEstado('montando')
                const p = await receptor.current.montar()
                setResultado({ dados: { cabecalhos: p.c, linhas: p.l }, nome: p.n || 'consolidado' })
                setEstado('pronto')
                return
              }
            }
          }
        } catch (e) {
          if (receptor.current.completo) {
            parar()
            setErro(e instanceof Error ? e.message : String(e))
            setEstado('erro')
            return
          }
        }
        setTimeout(loop, 60)
      }
      loop()
    } catch (e) {
      parar()
      setErro(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'O acesso à câmera foi negado. Libere a câmera para este site nas configurações do navegador.'
          : 'Não foi possível abrir a câmera neste aparelho.',
      )
      setEstado('erro')
    }
  }

  if (estado === 'pronto' && resultado)
    return (
      <PaginaMovel>
        <ResultadoDownload dados={resultado.dados} nome={resultado.nome} formato={formato} />
      </PaginaMovel>
    )

  const pct = progresso.total ? Math.round((progresso.recebidos / progresso.total) * 100) : 0

  return (
    <PaginaMovel>
      <Card>
        <CardHeader>
          <CardTitle>Receber planilha</CardTitle>
          <CardDescription>
            Aponte a câmera para a sequência de QR Codes na tela do computador e segure firme. Os quadros que faltarem
            aparecem de novo no próximo ciclo. Tudo fica só neste aparelho.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} className="size-full object-cover" playsInline muted />
            <canvas ref={canvasRef} hidden />
            {estado === 'lendo' && (
              <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/70 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
            )}
            {estado !== 'lendo' && (
              <div className="absolute inset-0 grid place-items-center text-white/80">
                {estado === 'montando' ? <Loader2 className="size-10 animate-spin" /> : <CameraOff className="size-10" />}
              </div>
            )}
          </div>

          {progresso.total > 0 && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex justify-between text-sm">
                <span>
                  {progresso.recebidos} de {progresso.total} quadros
                </span>
                <span className="font-semibold tabular-nums">{pct}%</span>
              </div>
              <div className="bg-muted h-2.5 overflow-hidden rounded-full">
                <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {estado === 'erro' && (
            <p className="text-destructive flex items-start gap-2 text-sm">
              <XCircle className="mt-0.5 size-4 shrink-0" /> {erro}
            </p>
          )}

          {estado === 'parado' || estado === 'erro' ? (
            <Button size="lg" className="h-12 w-full" onClick={iniciar}>
              {estado === 'erro' ? <RotateCcw /> : <Camera />} {estado === 'erro' ? 'Tentar de novo' : 'Abrir câmera'}
            </Button>
          ) : (
            <p className="text-muted-foreground text-center text-sm">
              {estado === 'montando' ? 'Montando a planilha…' : progresso.total ? 'Recebendo…' : 'Procurando o QR Code…'}
            </p>
          )}
        </CardContent>
      </Card>
    </PaginaMovel>
  )
}
