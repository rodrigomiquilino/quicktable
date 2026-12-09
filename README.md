# quickTable

Consolidação dinâmica e adaptativa de relatórios de saída/consumo de medicamentos e estoque (`.xlsx`, `.xls`, `.csv`), 100% no navegador, publicada no GitHub Pages. Exporta a visão atual em `.xlsx`/`.csv` e gera um QR Code que abre o download direto no celular.

## Privacidade e segurança

Pensado para relatórios com dados sensíveis, usados de forma anônima:

- **Nada sai do navegador.** Não há servidor, login, cookies, analytics nem fontes/scripts de terceiros. O build publicado tem uma Content Security Policy com `connect-src 'self'`, que faz o próprio navegador bloquear qualquer envio para outro endereço, mesmo que uma dependência tente.
- **O GitHub Pages não recebe os dados do QR Code.** Eles ficam depois do `#` do link, e essa parte nunca é enviada ao servidor. Ao abrir no celular, a página lê os dados, inicia o download e apaga os dados da barra de endereço. `no-referrer` impede que o endereço vaze para outros sites.
- **Nada fica guardado.** As planilhas só existem na memória da aba. O único dado persistido é o ajuste de colunas, quando você marca “Lembrar”, e mesmo assim só com nomes de colunas, nunca valores. O botão “Apagar ajustes salvos” no topo limpa tudo.
- **Leitor de planilhas isolado.** Os arquivos são lidos num Web Worker descartado logo depois, com tempo limite de 60 s e máximo de 100 MB. Se um arquivo malicioso explorar alguma falha do leitor, o efeito fica preso no worker. O deploy usa o SheetJS 0.20.3, que corrige as falhas conhecidas da 0.18.5.
- **Exemplos fictícios.** `public/exemplos/` foi gerado por script, com produtos genéricos, “Unidade A/B/C” e “usuario01…03”. Nenhum dado real faz parte do repositório.

## Exatidão dos dados

- Quando o relatório traz uma linha de total (“Total”, “Total geral”, “Subtotal”…), o app compara com a soma calculada e mostra **total confere** ou um aviso de divergência.
- Linhas com produto mas com quantidade vazia ou ilegível não somem em silêncio: elas entram como 0 e geram um aviso com a contagem.
- Os testes garantem que a soma agrupada é igual à soma detalhada em qualquer combinação de dimensões, e que um produto chamado “TOTAL…” com a linha completa não é confundido com um rodapé.

## Como rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes do motor de inferência/consolidação/QR
npm run build      # gera dist/
```

## Deploy no GitHub Pages

1. Envie o projeto para um repositório no GitHub (branch `main`).
2. Em **Settings → Pages → Build and deployment**, escolha **Source: GitHub Actions**.
3. O workflow `.github/workflows/deploy.yml` testa, compila e publica a cada push.

O `base` do Vite é relativo (`./`) e o roteamento é por hash (`#/export`), então funciona em `https://<usuario>.github.io/<qualquer-repo>/` sem configuração e sem 404 no refresh ou ao abrir pelo QR Code.

## Como funciona

| Etapa | Arquivo |
| --- | --- |
| Leitura (Web Worker, encoding UTF-8/Windows-1252, separador `;` `,` tab `\|`) | `src/lib/parse.ts`, `src/workers/parse.worker.ts` |
| Inferência do cabeçalho e dos papéis das colunas (sinônimos + amostragem) | `src/lib/inference.ts` |
| Adaptação para `RegistroAdaptado` (lote/validade combinados, números `1.234,56`) | `src/lib/adapt.ts` |
| Consolidação em `LinhaAgrupadaDinamica` com `subRows` | `src/lib/consolidate.ts` |
| Mapeamento manual lembrado por assinatura de cabeçalho (localStorage) | `src/lib/mappingStore.ts` |
| Exportação `.xlsx` / `.csv` (UTF-8 com BOM, `;`, decimal `,`) | `src/lib/exporters.ts` |
| QR Code (lz-string, limites de tamanho, rota `#/export`) | `src/lib/qr.ts`, `src/components/QrDialog.tsx`, `src/pages/ExportPage.tsx` |
| Tabela TanStack + shadcn/ui | `src/components/columns.tsx`, `src/components/DataTable.tsx` |

### Inferência

- **Cabeçalho:** pontua as 30 primeiras linhas (quantidade de textos, sinônimos conhecidos, linhas de dados abaixo) e ignora títulos, metadados, linhas em branco e totais.
- **Quantidade:** entre as colunas numéricas, prioriza `Dispensado` › `Saída` › `Consumo` › `Quantidade`, penalizando `Estoque`, `Saldo`, `Valor`, `Solicitado`… (que viram totais secundários).
- **Lote/Validade:** lê colunas separadas ou separa `LOTE - 31/12/2026`, `LOTE / 12/2026`, `Lote: X Val: Y`.
- **Dimensões:** sinônimos (`Setor`, `Unidade de Saúde`, `Farmácia`, `Apresentação`, `Tipo`, `Usuário`…) ou colunas de texto de baixa cardinalidade.
- Linhas de total/rodapé e cabeçalhos repetidos (quebra de página) são descartados e contados em “Linhas ignoradas”.

Se algo sair errado, **Ajustar colunas** permite trocar a linha do cabeçalho e o papel de cada coluna. Marcando “Lembrar”, o ajuste é reaplicado automaticamente em relatórios com o mesmo cabeçalho.

## Exemplos

`public/exemplos/` tem dois relatórios fictícios (gerados por `npm run exemplos`) usados no botão “teste com um exemplo” e nos testes:

- `saidas-farmacia-nov.xlsx`: título e metadados acima do cabeçalho, `Lote - Validade` combinado, total geral no rodapé.
- `consumo-almoxarifado-dez.csv`: Windows-1252, separador `;`, números `1.200` / `0,95`, colunas renomeadas e reordenadas.

## Observação sobre o SheetJS

O pacote `xlsx` do registro npm parou na versão 0.18.5 (com avisos de segurança conhecidos). A versão mantida é distribuída pelo CDN do SheetJS. Para atualizar:

```bash
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```
