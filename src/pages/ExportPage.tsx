import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Download, FileSpreadsheet, FileText, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { baixar, type DadosExportacao } from '@/lib/exporters'
import { formatarNumero } from '@/lib/normalize'
import { decodificarPayload, lerParametrosHash } from '@/lib/qr'

/** Rota #/export?f=xlsx&d=<lz-string>: aberta pelo QR Code no celular; decodifica e baixa o arquivo. */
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
  const [baixou, setBaixou] = useState(false)
  const disparado = useRef(false)

  // tira os dados da barra de endereço depois de lidos (não ficam visíveis nem num novo compartilhamento)
  useEffect(() => {
    if (params.d) history.replaceState(null, '', `${location.pathname}#/export?f=${formato}`)
  }, [params.d, formato])

  useEffect(() => {
    if (!resultado.ok || disparado.current) return
    disparado.current = true
    // alguns navegadores bloqueiam downloads automáticos: o botão abaixo fica como alternativa
    const t = setTimeout(() => {
      try {
        baixar(resultado.dados, formato, resultado.nome)
        setBaixou(true)
      } catch {
        /* usuário usa o botão manual */
      }
    }, 400)
    return () => clearTimeout(t)
  }, [resultado, formato])

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {resultado.ok ? <CheckCircle2 className="size-5 text-emerald-600" /> : <XCircle className="text-destructive size-5" />}
            {resultado.ok ? 'Download da planilha' : 'Não foi possível ler os dados'}
          </CardTitle>
          <CardDescription>
            {resultado.ok
              ? `${resultado.nome}.${formato} · ${formatarNumero(resultado.dados.linhas.length)} linha(s). ${
                  baixou ? 'O download deve ter começado.' : 'Preparando download…'
                } Se não começou, toque no botão abaixo.`
              : resultado.erro}
          </CardDescription>
        </CardHeader>
        {resultado.ok && (
          <CardContent className="grid gap-2 sm:grid-cols-2">
            <Button size="lg" onClick={() => baixar(resultado.dados, 'xlsx', resultado.nome)}>
              <FileSpreadsheet /> Baixar .xlsx
            </Button>
            <Button size="lg" variant="outline" onClick={() => baixar(resultado.dados, 'csv', resultado.nome)}>
              <FileText /> Baixar .csv
            </Button>
          </CardContent>
        )}
        <CardFooter>
          <Button variant="link" className="px-0" asChild>
            <a href="#/">
              <Download /> Abrir o quickTable
            </a>
          </Button>
        </CardFooter>
      </Card>

      <p className="text-muted-foreground px-1 text-xs">
        Os dados vieram dentro do próprio link e foram processados só neste aparelho: nada passou por servidor. Se o
        celular for compartilhado, apague o link do histórico do navegador e o arquivo baixado quando não precisar mais.
      </p>

      {resultado.ok && (
        <div className="rounded-md border">
          <Table className="text-xs">
            <TableHeader>
              <TableRow>
                {resultado.dados.cabecalhos.map((c) => (
                  <TableHead key={c}>{c}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {resultado.dados.linhas.slice(0, 50).map((l, i) => (
                <TableRow key={i}>
                  {l.map((v, j) => (
                    <TableCell key={j} className={typeof v === 'number' ? 'text-right tabular-nums' : undefined}>
                      {typeof v === 'number' ? formatarNumero(v) : v}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </main>
  )
}
