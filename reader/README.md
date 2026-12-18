# Leitor IFC com notas BCF — Limeira Engenharia

Visualizador de modelos IFC no navegador, feito sobre a That Open Engine
(`@thatopen/components` 3.6, `@thatopen/fragments` 3.6, `web-ifc` 0.0.77), com notas BCF 3.0.

## O que faz

- Abre um ou vários IFC ao mesmo tempo (federação por coordenadas compartilhadas) — botão ou arrastar e soltar.
- Converte para `.frag` e permite baixar o `.frag` (abre muito mais rápido nas próximas vezes).
- Seleção por clique (Ctrl + clique para vários) com painel de atributos, Psets e quantidades.
- Planos de corte (botão Corte → duplo clique numa face; Delete apaga o plano sob o mouse).
- Notas BCF: título, descrição, tipo, status, prioridade, fase, responsável, prazo, disciplinas.
  Cada nota grava a câmera, os elementos selecionados (GUIDs IFC) e uma captura da tela.
- Abrir uma nota leva a câmera à vista e destaca os elementos; “Isolar elementos” esconde o resto.
- Comentários por nota, edição de status/campos, filtro e busca.
- Importar/exportar `.bcf` (compatível com Revit, Navisworks, Solibri, Trimble Connect, BIMcollab etc.).
- As notas ficam gravadas no próprio navegador (IndexedDB) e voltam ao recarregar a página.

## Modo portal (dentro da Área do cliente e da área interna)

Com `?portal=1` no endereço, o leitor funciona como parte do portal da Limeira:

- o portal abre o leitor numa moldura em tela cheia (com “Abrir em janela própria”) ou direto numa janela própria;
- os IFC chegam do portal (os da revisão aberta; na demonstração, o IFC gerado do modelo, um por disciplina);
- a lista de notas é a da etapa no portal, com a situação de cada uma; “Ir para a vista” aplica a câmera, o elemento
  e as camadas (disciplina oculta ou transparente) da nota;
- “+ Nova nota” manda ao portal título, tipo, observações, câmera, GUIDs selecionados, disciplinas ocultas e a captura.
  **Quem decide é o portal**: confere quem pode criar nota, em que revisão e se o projeto está cancelado, com as mesmas
  regras do botão “Nova nota” do visualizador, e grava pelo mesmo caminho;
- no computador e no tablet as notas do modelo ficam só aqui (v36): **Responder**, **Atender na próxima revisão** (Limeira),
  **Encerrar** e **Comparar** (a fotografia da nota × a mesma vista no modelo aberto) aparecem conforme `acoes` de cada nota,
  que o portal calcula; o leitor pede (`acao-nota`) e o portal confere de novo e grava. Uma nota aberta na revisão em que
  foi feita compara pedindo ao portal que reabra o leitor na revisão que a atendeu (`abrir-revisao`). “Aguardam você”
  filtra o que é a sua vez. Aprovar a etapa, pedir ajustes e BCF ficam na página do portal;
- v37: a resposta do portal só chega depois que o servidor aceitou a gravação (ou com "pendente", sem conexão);
  fotografias de nota em JPEG (no servidor viram arquivo); imagens só de fonte conhecida (dado de imagem ou
  `/api/v1/files/…`); cartões de nota com papel de botão (Enter e espaço);
- cada arquivo de `abrir` chega em `dados` ou em `url`: o leitor baixa pela mesma origem, com a sessão do portal
  (`/api/v1/files/<id>?ver=1` para o IFC, `/api/v1/files/<id>/fragments` para o `.frag` que o servidor já converteu).
  Um nome terminado em `.frag` abre direto, sem converter o IFC no navegador: é o caminho dos modelos grandes;
- sem arquivos locais, autor digitado, importação/exportação BCF nem notas no navegador.

No tablet (até 1024 px) modelos e propriedades viram uma gaveta (botão "Propriedades"); em pé (até 900 px) as notas também
(botão "Notas"). No toque, o plano de corte é criado com dois toques numa face. Celular não é alvo do leitor.

**Imagens para o portal (`?portal=1&tarefa=1`)**: o portal abre o leitor numa moldura invisível e pede a imagem da
revisão (`miniatura`) e fotografias de vistas de notas (`vistas`); o leitor carrega o IFC, aplica câmera, elementos,
camadas e corte de cada uma, fotografa e devolve (`tarefa-feita`). As fotografias leem o quadro que está na tela
(`preserveDrawingBuffer`): um render avulso não mostra a transparência das disciplinas. Atenção: o Highlighter, ao trocar
a seleção, devolve a opacidade original dos modelos — por isso a transparência é aplicada depois da seleção e reaplicada
a cada troca. Corte das notas: `{ n, c }` nas coordenadas do projeto (n·x + c ≥ 0 visível, como no three.js e no BCF).

A conversa é por `postMessage` (ver o cabeçalho de `src/portal.ts`). O leitor só aceita mensagens da janela que o abriu,
na mesma origem (ou na indicada em `?origem=`). As coordenadas trocadas são as do IFC com Y para cima — as mesmas das
notas BCF —, então uma nota feita no leitor abre no visualizador do portal na mesma vista, e vice-versa.

Este leitor é o módulo `reader/` do repositório `cde-app-backend`. A `api` serve o build em `/leitor/`
(`READER_DIR=/srv/reader`; a pasta do build é `READER_DIST`, padrão `infra/reader`). No servidor antigo
(`cde-backend`), ele ficava em `front/leitor/`.

## Testar sem o portal

`teste-portal/` é uma página que faz o papel do portal: abre o leitor numa moldura (`?portal=1`), espera o `pronto` e
manda `abrir` com um modelo pequeno (`modelo.ifc`, uma parede dupla, e o `modelo.frag` que o conversor do servidor
gerou dele), por dados ou por URL. Ela fica fora do build de produção (e da imagem Docker): copie a pasta para
`infra/reader/teste-portal/` e abra `/leitor/teste-portal/`. Os modos por URL pedem `/api/v1/files/<id>/fragments` e `/api/v1/files/<id>?ver=1`, então
exigem estar logado na API e informar o id de um arquivo real.

## Gerar o build e servir pela api

Na raiz do repositório, sem instalar nada além do Docker:

```bash
docker build --target dist --output infra/reader ./reader
```

Isso instala as dependências, roda `npm run build` (checagem de tipos + Vite) e grava o site estático em `infra/reader/`
(caminhos relativos, os `.wasm` do web-ifc vão junto em `wasm/`; não há dependência do unpkg). Com `READER_DIR=/srv/reader`
no `.env`, a api passa a servir o leitor em `/leitor/`.

## Rodar no seu computador (desenvolvimento)

Precisa do Node.js 24 e do npm. Dentro de `reader/`:

```bash
npm ci
```

```bash
npm run dev
```

Abra o endereço que aparecer (normalmente http://localhost:5173). Para parar o servidor: Ctrl+C.
`npm run build` faz o mesmo build do Docker, em `reader/dist/`.

## Estrutura

| Arquivo | Conteúdo |
|---|---|
| `src/visualizador.ts` | Cena 3D, carregamento IFC/.frag, seleção, propriedades, corte, isolamento |
| `src/notas.ts` | Notas BCF: criar, comentar, editar, navegar, importar/exportar, gravação no navegador |
| `src/main.ts` | Interface: painéis, botões, formulário, lista e detalhe das notas |
| `src/portal.ts` | Modo portal: recebe os IFC e as notas do portal, pede a criação de nota ao portal |
| `src/estilo.css` | Visual |
| `scripts/copiar-wasm.mjs` | Copia os `.wasm` do web-ifc para `public/wasm/` antes do dev/build |

## Limitações conhecidas

- Notas ficam só no navegador de quem criou. Para várias pessoas verem as mesmas notas é preciso
  o backend (Parte 2 do guia): guardar o `.bcf` ou as notas num banco, atrás do login.
- IFC grande é convertido no navegador a cada abertura; para uso real, converta uma vez e use o `.frag`.
- A captura da tela é PNG (cerca de 0,5–1 MB por nota).
- Para depurar pelo console (F12), o objeto `leitor` expõe `leitor.v` (visualizador) e `leitor.notas`.
