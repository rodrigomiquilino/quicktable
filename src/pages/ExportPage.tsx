import { useEffect, useMemo, useState } from 'react'
import { XCircle } from 'lucide-react'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PaginaMovel } from '@/components/PaginaMovel'
import { ResultadoDownload } from '@/components/ResultadoDownload'
import type { DadosExportacao } from '@/lib/exporters'
import { decodificarPayload, desempacotar, lerParametrosHash } from '@/lib/qr'
import { receber } from '@/lib/linkCurto'

type Resultado = { ok: true; nome: string; dados: DadosExportacao } | { ok: false; erro: string } | null

const nomePadrao = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `quicktable-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/**
 * Aberta pelo QR Code (link único) no celular.
 *  #/e?f=x|c&z=<dados>          formato compacto (colunar + deflate)
 *  #/l?f=x|c&u=<id>&k=<chave>  link curto: arquivo cifrado no ntfy.sh, chave só no link
 *  #/export?f=xlsx|csv&d=<...>  formato antigo (lz-string), mantido para links já gerados
 */
export default function ExportPage({ hash }: { hash: string }) {
  const params = useMemo(() => lerParametrosHash(hash), [hash])
  const formato = params.f === 'csv' || params.f === 'c' ? 'csv' : 'xlsx'
  const [resultado, setResultado] = useState<Resultado>(null)

  useEffect(() => {
    let vivo = true
    const ler = async (): Promise<Resultado> => {
      try {
        if (params.z) return { ok: true, nome: nomePadrao(), dados: await desempacotar(params.z) }
        if (params.u && params.k) return { ok: true, nome: nomePadrao(), dados: await receber(params.u, params.k) }
        if (params.d) {
          const p = decodificarPayload(params.d)
          return { ok: true, nome: p.n || 'consolidado', dados: { cabecalhos: p.c, linhas: p.l } }
        }
        throw new Error('Link sem dados. Gere um novo QR Code no computador.')
      } catch (e) {
        return { ok: false, erro: e instanceof Error ? e.message : String(e) }
      }
    }
    ler().then((r) => vivo && setResultado(r))
    return () => {
      vivo = false
    }
  }, [params])

  // tira os dados da barra de endereço depois de lidos
  useEffect(() => {
    if (resultado && (params.d || params.z || params.k)) history.replaceState(null, '', `${location.pathname}#/export?f=${formato}`)
  }, [resultado, params.d, params.z, params.k, formato])

  if (!resultado) return <PaginaMovel><p className="text-muted-foreground p-6 text-center text-sm">Abrindo os dados…</p></PaginaMovel>

  return (
    <PaginaMovel>
      {resultado.ok ? (
        <ResultadoDownload dados={resultado.dados} nome={resultado.nome} formato={formato} cifrado={!!params.k} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <XCircle className="text-destructive size-5" /> Não foi possível ler os dados
            </CardTitle>
            <CardDescription>{resultado.erro}</CardDescription>
          </CardHeader>
        </Card>
      )}
    </PaginaMovel>
  )
}
