# quickTable

**Consolide relatórios de saída de medicamentos e estoque em segundos, direto no navegador, sem mandar nenhum dado para lugar nenhum.**

🔗 **[Abrir o app](https://rodrigomiquilino.github.io/quicktable/)** · roda 100% no navegador · sem login · sem servidor

![Visão agrupada com as saídas que compõem cada total](docs/visao-agrupada.png)

## Por que eu fiz isso

Quem trabalha com farmácia e almoxarifado na saúde pública conhece a rotina: todo mês chega um relatório de saídas do sistema, cada unidade exporta de um jeito, a planilha vem com três linhas de título antes do cabeçalho, as colunas mudam de nome de uma versão para outra ("Qtd", "Qtde Saída", "Dispensado"…) e no fim alguém passa a tarde montando tabela dinâmica para responder uma pergunta simples: *quanto saiu de cada medicamento?*

Eu queria uma ferramenta que:

- **entendesse a planilha sozinha**, mesmo quando o formato muda;
- **somasse do jeito que eu precisasse** (por medicamento, por unidade, por setor, por lote…) e mostrasse de onde veio cada número;
- **fosse segura para dados sensíveis**, sem instalar nada e sem subir arquivo para nenhum servidor;
- e me deixasse **levar o resultado para o celular** sem cabo, e-mail ou WhatsApp.

O quickTable é isso.

## O que ele faz

**📥 Importa e entende a planilha.** Aceita `.xlsx`, `.xls` e `.csv`, inclusive CSV com `;` exportado pelo Excel em português e arquivo em Windows-1252. Ele encontra a linha de cabeçalho real, ignorando títulos, metadados, linhas em branco e o "Total geral" do rodapé, e descobre sozinho qual coluna é código, medicamento, quantidade, lote, validade e quais são dimensões (setor, unidade, usuário…).

**🧮 Consolida de forma dinâmica.** É só escolher por quais colunas agrupar, e em que ordem. A tabela soma as quantidades, conta os movimentos, lista os lotes e mostra a próxima validade. Cada linha expande e mostra as saídas individuais que formam aquele total. Dá para importar vários arquivos de uma vez e consolidar tudo junto.

**✅ Confere os números.** Quando o relatório traz uma linha de total, o app compara com a soma que ele mesmo calculou e mostra **total confere**, ou avisa se algo não bate. Quantidades ilegíveis não somem em silêncio: elas geram aviso.

**🎛️ Um painel só para personalizar a visão.** Atalhos de agrupamento ("Por medicamento", "Medicamento por unidade"…), interruptores para escolher e ordenar os campos, filtros por valor com busca e contagem, e quais colunas aparecem, tanto na tabela de grupos quanto nas saídas que aparecem ao expandir cada grupo. Tudo no mesmo lugar, que no computador abre na lateral e no celular sobe de baixo, como num app. A exportação segue exatamente as colunas que estão na tela.

<p align="center"><img src="docs/painel.png" width="720" alt="Painel de personalização com filtros por valor" /></p>

**🛠️ Deixa você corrigir.** Se o relatório vier com uma coluna que ele não reconhece, o botão *Mapeamento* mostra o que foi detectado, com exemplos de cada coluna, e deixa trocar o papel de qualquer uma. Esse ajuste pode ficar lembrado para o próximo relatório com o mesmo cabeçalho.

**📤 Exporta em .xlsx ou .csv**, respeitando as colunas visíveis, o filtro, a busca e a ordenação que estão na tela.

**📱 Manda para o celular por QR Code, de qualquer tamanho.** Quando a planilha é pequena, os dados vão compactados dentro do próprio link: escaneou, baixou. O link guarda os dados por coluna, com dicionário para valores repetidos e compressão `deflate`, o que deixa o QR uns 45% menor; se ainda assim não couber, o app manda só as colunas essenciais. Quando é grande demais para um QR só, o app mostra uma **sequência animada de QR Codes**. O celular abre o receptor, aponta a câmera para a tela e vai juntando os quadros, em qualquer ordem, até completar. Os que faltarem aparecem de novo na próxima volta, e uma verificação no final garante que nada chegou corrompido. Testei com 1.500 linhas: 24 quadros, uns 5 segundos.

Se preferir um QR pequeno e rápido de ler, existe também o **link curto criptografado**, que só é usado quando você pede. Os dados são criptografados no navegador com AES-256 e uma chave nova a cada envio. Só o arquivo cifrado vai para o [ntfy.sh](https://ntfy.sh), um serviço open source que o apaga em até 3 horas. A chave fica só no QR Code, depois do `#`, e nunca chega a servidor nenhum. Com isso, 1.500 linhas viram um link de pouco mais de 100 caracteres.

<p align="center"><img src="docs/qrcode.png" width="420" alt="QR Code para baixar no celular" /> <img src="docs/celular.png" width="220" alt="Página de download no celular" /></p>
<p align="center"><img src="docs/qr-sequencia.png" width="520" alt="Sequência animada de QR Codes para planilhas grandes" /></p>

**📲 Funciona como app no celular.** Dá para instalar na tela inicial (Android e iPhone), abre em tela cheia e funciona sem internet. No celular, a tabela vira uma lista de cartões, que se expandem num toque, e as ações ficam numa barra inferior ao alcance do polegar.

<p align="center"><img src="docs/app-celular.png" width="260" alt="quickTable no celular" /> <img src="docs/app-celular-colunas.png" width="260" alt="Escolha de colunas no celular, no tema escuro" /></p>

## Privacidade em primeiro lugar

Relatórios de dispensação têm informação sensível. Por isso, desde o início, eu tomei algumas decisões:

- **Nada sai do navegador.** Não existe backend, login, cookie, analytics nem script de terceiros. O site publicado tem uma *Content Security Policy* (`connect-src`), então o próprio navegador bloqueia qualquer tentativa de enviar dados para fora, até mesmo uma vinda de uma dependência. O único destino liberado além do próprio site é o `ntfy.sh`, usado só pelo link curto opcional e só com dados cifrados.
- **O QR Code não passa pelo servidor.** No QR único, os dados ficam depois do `#` do link, e essa parte nunca é enviada ao GitHub Pages; depois de lidos no celular, eles são apagados da barra de endereço. Na sequência animada, os dados vão direto da tela para a câmera: o link do receptor não carrega dado nenhum, e a imagem da câmera é lida só no aparelho. A única exceção é o link curto, que é opcional: ele envia só os dados cifrados, e a *Content Security Policy* libera apenas `ntfy.sh` para isso.
- **Nada fica guardado.** As planilhas só existem na memória da aba. O único dado salvo é o ajuste de colunas, quando você pede, e mesmo assim só com nomes de colunas, nunca valores. Um botão apaga tudo.
- **O leitor de planilhas roda isolado** num Web Worker descartável, com tempo limite e limite de tamanho.
- **O modo offline guarda só o próprio app** (HTML, JS, ícones), nunca as suas planilhas, que são lidas do aparelho e não baixadas.
- **As planilhas usadas nos testes são fictícias**, geradas por script, e não são publicadas no site.

## Como foi construído

| | |
| --- | --- |
| Interface | React 19, TypeScript, Tailwind CSS v4, componentes shadcn/ui (Radix) |
| Tabela | TanStack Table v8: ordenação, busca, paginação e linhas expansíveis |
| Planilhas | SheetJS, lendo num Web Worker |
| QR Code | `qrcode.react`, compressão `deflate` nativa (com `lz-string` de reserva) e leitura pela câmera com `BarcodeDetector` ou `jsQR` |
| Testes | Vitest: 56 testes cobrindo inferência, números pt-BR, consolidação, CSV e QR Code |
| Deploy | GitHub Actions → GitHub Pages, com roteamento por hash (`#/export`) |

Algumas partes de que eu gosto:

- **O motor de inferência** (`src/lib/inference.ts`) pontua as primeiras 30 linhas para achar o cabeçalho e combina um dicionário de sinônimos com uma amostragem dos valores para decidir o papel de cada coluna. Quando há várias colunas numéricas, ele prioriza *Dispensado › Saída › Consumo › Quantidade* e penaliza *Estoque, Saldo, Valor, Solicitado*, que viram totais secundários.
- **Números brasileiros.** O app detecta por arquivo se `1.234` significa mil duzentos e trinta e quatro ou um vírgula dois três quatro.
- **Lote e validade juntos.** Ele separa formatos como `AB123 - 31/12/2026`, `AB123 / 12/2026` e `Lote: X Val: Y`.
- **A soma agrupada sempre bate com a detalhada**, e isso é garantido por teste em várias combinações de agrupamento.

```
src/
├── lib/            # motor: parse, inferência, adaptação, consolidação, exportação, QR
├── workers/        # leitura de planilhas isolada
├── components/     # tabela, diálogos e controles (shadcn/ui)
└── pages/          # app principal e a rota #/export aberta pelo celular
```

## Rodando localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes
npm run build      # versão de produção em dist/
```

Os testes usam dois relatórios fictícios, em `src/lib/__fixtures__`:

- um `.xlsx` com título, `Lote - Validade` numa coluna só e total no rodapé;
- um `.csv` com `;`, em Windows-1252, com números `1.200` e colunas renomeadas.

## Próximos passos

- [x] Unificar dimensões equivalentes entre arquivos diferentes ("Unidade" e "Unidade de Saúde")
- [x] Modo escuro
- [x] Experiência de app no celular (PWA instalável e offline)
- [x] QR Code para planilhas de qualquer tamanho (sequência animada)
- [x] Painel para escolher agrupamentos, filtros e colunas
- [ ] Gráfico de consumo por período
- [ ] Alerta de estoque mínimo cruzando com relatório de saldo

---

Feito por [Rodrigo Miquilino](https://github.com/rodrigomiquilino). Sugestões e issues são bem-vindas.
