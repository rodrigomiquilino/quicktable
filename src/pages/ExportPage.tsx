import { useEffect, useMemo } from 'react'
import { XCircle } from 'lucide-react'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PaginaMovel } from '@/components/PaginaMovel'
import { ResultadoDownload } from '@/components/ResultadoDownload'
import type { DadosExportacao } from '@/lib/exporters'
import { decodificarPayload, lerParametrosHash } from '@/lib/qr'

/** Rota #/export?f=xlsx&d=<lz-string>: aberta pelo QR Code (link único) no celular. */
export default function ExportPage({ hash }: { hash: string }) {
  const params = useMemo(() => lerParametrosHash(hash), [hash])
  const formato = params.f === 'csv' ? 'csv' : 'xlsx'
  const resultado = useMemo(() => {
    try {
      if (!params.d) throw new Error('Link sem dados. Gere um novo QR Code no computador.')
      const p = decodificarPayload(params.d)
      return { ok: true as const, nome: p.n || 'consolidado', dados: { cabecalhos: p.c, linhas: p.l } as DadosExportacao }
    } catch (e) {
      return { ok: false as const, erro: e instanceof Error ? e.message : String(e) }
    }
  }, [params])

  // tira os dados da barra de endereço depois de lidos
  useEffect(() => {
    if (params.d) history.replaceState(null, '', `${location.pathname}#/export?f=${formato}`)
  }, [params.d, formato])

  return (
    <PaginaMovel>
      {resultado.ok ? (
        <ResultadoDownload dados={resultado.dados} nome={resultado.nome} formato={formato} />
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
