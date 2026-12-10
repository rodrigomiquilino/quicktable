import { useEffect, useState } from 'react'
import { CheckCircle2, FileSpreadsheet, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { baixar, type DadosExportacao } from '@/lib/exporters'
import { formatarNumero } from '@/lib/normalize'

/** Dados recebidos no celular: inicia o download sozinho e oferece botões e uma prévia. */
export function ResultadoDownload({ dados, nome, formato, cifrado = false }: { dados: DadosExportacao; nome: string; formato: 'xlsx' | 'csv'; cifrado?: boolean }) {
  const [baixou, setBaixou] = useState(false)

  useEffect(() => {    // alguns navegadores bloqueiam downloads automáticos: os botões ficam como alternativa
    const t = setTimeout(() => {
      try {
        baixar(dados, formato, nome)
        setBaixou(true)
      } catch {
        /* usuário usa o botão */
      }
    }, 400)
    return () => clearTimeout(t)
  }, [dados, formato, nome])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-emerald-600" /> Planilha pronta
          </CardTitle>
          <CardDescription>
            {nome}.{formato} · {formatarNumero(dados.linhas.length)} linha(s).{' '}
            {baixou ? 'O download deve ter começado.' : 'Preparando download…'} Se não começou, toque num botão abaixo.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <Button size="lg" className="h-12" onClick={() => baixar(dados, 'xlsx', nome)}>
            <FileSpreadsheet /> Baixar .xlsx
          </Button>
          <Button size="lg" variant="outline" className="h-12" onClick={() => baixar(dados, 'csv', nome)}>
            <FileText /> Baixar .csv
          </Button>
        </CardContent>
      </Card>

      <p className="text-muted-foreground px-1 text-xs">
        {cifrado
          ? 'Os dados vieram criptografados e foram abertos só neste aparelho, com a chave que estava no QR Code.'
          : 'Os dados chegaram por QR Code e foram processados só neste aparelho: nada passou por servidor.'}{' '}
        Se o celular for compartilhado, apague o arquivo baixado quando não precisar mais.
      </p>

      <div className="overflow-hidden rounded-xl border">
        <Table className="text-xs">
          <TableHeader>
            <TableRow>
              {dados.cabecalhos.map((c) => (
                <TableHead key={c}>{c}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {dados.linhas.slice(0, 50).map((l, i) => (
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
        {dados.linhas.length > 50 && (
          <p className="text-muted-foreground border-t px-3 py-2 text-xs">
            Prévia das 50 primeiras de {formatarNumero(dados.linhas.length)} linhas. O arquivo tem todas.
          </p>
        )}
      </div>
    </div>
  )
}
