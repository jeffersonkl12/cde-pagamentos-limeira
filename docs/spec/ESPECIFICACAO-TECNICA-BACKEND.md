# CDE Limeira — Especificação Técnica do Back-end (versão definitiva)

> **Documento normativo** para implementação por agente de IA, com revisão humana.
> Descreve **o que construir, as regras que o servidor deve impor, as restrições e as recomendações** para a infraestrutura e o código do back-end do portal da Limeira Engenharia (Área do cliente + área interna).

| | |
|---|---|
| **Versão do documento** | 1.0 — 16/12/2026 |
| **Escopo** | Somente back-end e infraestrutura. O front (`portal.html`, `ponte.js`, leitor IFC) **não é reescrito** nesta etapa |
| **Fontes analisadas** | `cde-backend` (piloto v37–v39), `teste-modelo-v39` (protótipo HTML v39) e `leitor-ifc` (That Open + BCF) |
| **Idioma** | Domínio, tabelas, rotas e mensagens de erro em **português (pt-BR)**, como no piloto. Comentários de infraestrutura podem ser em português |

---

## Sumário

0. [Como usar este documento](#0-como-usar-este-documento)
1. [Contexto, objetivo e escopo](#1-contexto-objetivo-e-escopo)
2. [Decisões de arquitetura](#2-decisões-de-arquitetura)
3. [Requisitos funcionais por módulo](#3-requisitos-funcionais-por-módulo)
4. [Perfis, papéis e matriz de permissões](#4-perfis-papéis-e-matriz-de-permissões)
5. [Modelo de dados](#5-modelo-de-dados)
6. [Máquinas de estado](#6-máquinas-de-estado)
7. [Regras de negócio (catálogo normativo)](#7-regras-de-negócio-catálogo-normativo)
8. [Contrato de API](#8-contrato-de-api)
9. [Eventos, auditoria e notificações](#9-eventos-auditoria-e-notificações)
10. [Rotinas agendadas](#10-rotinas-agendadas)
11. [Requisitos não funcionais](#11-requisitos-não-funcionais)
12. [Segurança e privacidade (LGPD)](#12-segurança-e-privacidade-lgpd)
13. [Infraestrutura e implantação](#13-infraestrutura-e-implantação)
14. [Operação: observabilidade, backup e restauração](#14-operação-observabilidade-backup-e-restauração)
15. [Estratégia de testes e critérios de aceite](#15-estratégia-de-testes-e-critérios-de-aceite)
16. [Plano de implementação em fases](#16-plano-de-implementação-em-fases)
17. [Decisões abertas, lacunas do piloto e riscos](#17-decisões-abertas-lacunas-do-piloto-e-riscos)
18. [Anexos](#18-anexos)

---

## 0. Como usar este documento

### 0.1 Hierarquia de fontes (em caso de conflito)

1. **Este documento** — vence sempre, exceto onde uma regra estiver marcada `[PILOTO=VERDADE]`.
2. **Código e testes do piloto** (`cde-backend/app/`, `cde-backend/tests/`) — os testes são a **especificação executável** das regras já validadas (isolamento, mescla, v32, v37–v39). Todo teste do piloto deve ter equivalente no sistema novo.
3. **Protótipo HTML** (`area-interna-limeira-39.html`, `area-do-cliente-39.html`, equivalentes ao `front/portal.html`) — única fonte das regras marcadas `[FRONT]`, hoje só existentes no navegador.

### 0.2 Marcas de origem

| Marca | Significado |
|---|---|
| `[PILOTO]` | Já implementado e testado no servidor atual. Preservar o comportamento |
| `[FRONT]` | Existe **só no navegador** (JS do protótipo). **Deve migrar para o servidor**; o navegador deixa de ser fonte de verdade |
| `[NOVO]` | Não existe em lugar nenhum. Definido por esta especificação |
| `[D-nn]` | Depende de decisão aberta (seção 17). Usar o **default** indicado enquanto não houver resposta |
| `[G-nn]` | Lacuna/risco do piloto que o sistema novo **deve corrigir** (seção 17.2) |

### 0.3 Convenções normativas

- **DEVE / NÃO DEVE** = obrigatório / proibido. **DEVERIA** = recomendado, desvio exige justificativa escrita. **PODE** = opcional.
- Identificadores: `RF-` requisito funcional, `RN-` regra de negócio, `RNF-` não funcional, `SEG-` segurança, `INF-` infraestrutura, `OP-` operação, `API-` contrato de API, `T-` teste.
- **Regra de ouro:** o servidor **nunca confia** em estado derivado enviado pelo cliente (valores, datas calculadas, status, autoria, permissões). Ele recebe **intenções** (comandos) e calcula o resto.

### 0.4 Regras de trabalho para o agente implementador

1. **Não invente regra de negócio.** Se algo não estiver aqui nem no piloto, aplique o default da seção 17 e registre a suposição em `docs/SUPOSICOES.md`.
2. **Entregue por fases** (seção 16). Cada fase termina com testes passando e a lista "Definição de pronto" cumprida. Não comece a fase N+1 com a N quebrada.
3. **Não toque no front nem no piloto** (`front/`, `cde-backend/`): o piloto segue em produção intacto até o *cutover* (ADR-05, §8.1). Correção crítica no piloto exige registro em `docs/DIVERGENCIAS.md` para ser refletida no sistema novo.
4. **Nunca** use `dados-demo.json` em produção. **Nunca** versione segredos (`.env`, chaves, senhas). Gere senhas de teste no código de teste, não em documentação.
5. **Toda mudança de esquema é uma migração versionada.** Proibida a criação/alteração automática de esquema a partir do modelo em produção (o piloto cria as tabelas a partir do modelo em tempo de execução — [G-12]).
6. Ao encontrar divergência entre este documento e o piloto, **pare e registre** em `docs/DIVERGENCIAS.md` antes de decidir.
7. Mensagens ao usuário em **pt-BR**, claras, sem vazar detalhes internos nem dados de outros clientes.
8. **Este documento é agnóstico de tecnologia.** Linguagem, framework, SGBD, acesso a dados, bibliotecas e ferramentas **não são prescritos**: o implementador escolhe pelos critérios do §2 e registra a escolha em `docs/adr/`. Nomes de produtos (Docker, Traefik, SMTP, n8n…) aparecem apenas como **restrições do ambiente existente** (§13), e todo "ex.:" é ilustrativo, nunca obrigatório.

---

## 1. Contexto, objetivo e escopo

### 1.1 O que é o sistema

A **Limeira Engenharia** presta projetos de arquitetura e engenharia em **BIM**. O **CDE** (*Common Data Environment*, NBR ISO 19650) é o portal onde:

- o **cliente** (construtora/incorporadora) pede propostas, aprova, contrata, acompanha etapas, comenta o modelo 3D, aprova entregas, paga parcelas e baixa os arquivos finais;
- a **Limeira** (equipe interna) responde pedidos, emite propostas e contratos, publica revisões do modelo e pranchas, responde notas, replaneja e conclui o projeto.

São **dois ambientes** (`cliente` e `limeira`) servidos pelo mesmo back-end, com **isolamento estrito entre clientes**.

### 1.2 Inventário das 3 pastas

| Pasta | O que é | Papel nesta entrega |
|---|---|---|
| `cde-backend/` | Servidor piloto já existente (foi escrito em Python/FastAPI: **dado histórico, não requisito**; roda em Docker + Traefik). Guarda cada objeto do portal como **documento JSON versionado** e entrega a cada pessoa só o que ela pode ver. Inclui `front/` (portal gerado + ponte + leitor) | **Oráculo de comportamento** (regras, testes, infraestrutura). **Não será estendido**: a versão definitiva é um projeto novo, em tecnologia a escolher (ADR-01, ADR-13) |
| `teste-modelo-v39/` | Dois HTMLs de demonstração (área do cliente e área interna) com ~5.000 linhas de regras de tela e leitor embutido; sem servidor | **Fonte das regras `[FRONT]`** (prazos, parcelas, cronograma, ações de nota, etapas de contratação) |
| `leitor-ifc/` | Leitor IFC (That Open + web-ifc, TypeScript/Vite) com notas BCF; modo portal por `postMessage` | **Fora do escopo de código.** Define o protocolo e as necessidades futuras do servidor (geração de `.frag` e miniaturas) |

### 1.3 Estado atual (piloto) e por que não basta

O piloto grava o **documento inteiro** que o navegador envia (`POST /api/sincroniza`) e valida a **diferença** entre antes e depois (`regras.py`, `regras_projeto.py`), com mescla de três vias para edição simultânea. Foi uma escolha correta para subir rápido, mas tem limites estruturais:

- **As regras são "validadores de diff"**: cada regra nova exige prever o que o cliente *poderia* ter alterado. É frágil e cresce sem fim.
- **Parte das regras só existe no navegador** (`[FRONT]`): gate de etapa por pagamento, relógio de prazos, `entregaCompletaEm`, cálculo de valor, geração de ids, criação de projeto.
- **Regras "brandas" só registram** (`REGRAS_MODO=registrar`) — em produção isso é política de "deixa passar".
- **Identidade por nome** (`coordLimeira = "Eng. Rafael Souza"`) em vez de id.
- **Sem migrações, sem CI, restauração de backup nunca ensaiada**, upload e gravação não transacionais.

O **README do próprio piloto** já aponta o caminho: *"trocar, coleção por coleção, a gravação de documento inteiro por ações explícitas (`POST /propostas/{id}/aprovar` etc.)"*. Esta especificação formaliza esse caminho.

### 1.4 Objetivo desta entrega

Entregar o **back-end definitivo**: API por **comandos de domínio**, modelo relacional com migrações, todas as regras duras no servidor, integrações atrás de adaptadores, rotinas, auditoria imutável, infraestrutura reprodutível (Docker/Traefik), observabilidade e backup testado — **mantendo o front atual funcionando** durante a transição (8.1).

### 1.5 Dentro e fora do escopo

| Dentro | Fora (nesta etapa) |
|---|---|
| API, regras, banco, arquivos, auth, rotinas, notificações, auditoria | Reescrever o front ou o leitor IFC |
| Migração **única** dos dados do piloto e plano de *cutover* (§16.3) | Compatibilidade com `ponte.js` e `/api/sincroniza` (**não** será implementada — ADR-05) · Aplicativo móvel nativo |
| Adaptadores de assinatura eletrônica e pagamento (modo `manual` no piloto) | Integração real D4Sign/PIX/boleto (adaptador e contrato prontos; implementação de provedor na Fase 6, após decisão D-04/D-05) |
| Conversão IFC→`.frag` e miniatura no servidor (Fase 7, opcional) | Edição de modelo 3D no servidor |
| Ambiente de homologação, CI, backup/restauração | Multi-região / alta disponibilidade (ver RNF) |

### 1.6 Glossário

| Termo | Significado |
|---|---|
| **Master** | Perfil com poder total no seu lado. Existe no cliente e na Limeira |
| **Gerência** | Acompanha todos os projetos sem comentar/aprovar e sem ver valores. Na Limeira, aprova replanejamento |
| **Coordenador (Limeira)** | Perfil `equipe` da Limeira; coordena projetos. Só `master` e `equipe` podem coordenar |
| **Coordenador do projeto (cliente)** | Pessoa do cliente com papel `coord` naquele projeto. **Um por projeto.** Só ele faz notas e aprova etapas |
| **Projetista** | Arquiteto/engenheiro da Limeira que assina documentos. **Sem conta** no portal |
| **Etapa / fase** | `preliminar`, `conceitual`, `basico`, `executivo` (+ "Entrega final" no cronograma e "complementares" fora da sequência) |
| **Revisão P / C / R** | `P01…` revisão compartilhada do modelo; `C01…` versão publicada (final da etapa); `R01…` revisão de **proposta** |
| **Estado de adequação** | `S1` em coordenação · `S2` para consulta · `S3` para análise do cliente · `S4` para aprovação · `A1` aprovado em órgão público · `A2` liberado para obra · `A3` como construído · `PUB` publicado · `AR` arquivado |
| **IFC / BCF / .frag** | Modelo BIM aberto / formato de notas BIM (2.1 e 3.0) / modelo convertido para abertura rápida (That Open) |
| **Nota** | Apontamento no modelo (BCF) ou comentário em prancha. Tipos: `comentario`, `duvida`, `problema` |
| **Parcela** | 3 parcelas do contrato: 40% (assinatura), 30% (aprovação do básico), 30% (aprovação do executivo) |
| **Dia útil (d.u.)** | Segunda a sexta (feriados: [D-03]) |
| **Vez** | De quem é a próxima ação: `cli` (cliente), `lim` (Limeira) ou `fim` |

---

## 2. Decisões de arquitetura

Cada decisão: **decisão → motivo → alternativa rejeitada**. Alterar exige registro em `docs/adr/`.

| ID | Decisão | Motivo | Alternativa rejeitada |
|---|---|---|---|
| **ADR-01** | **Tecnologia não prescrita.** Linguagem, framework, SGBD, acesso a dados, fila e bibliotecas são **escolha do implementador**, registrada em `docs/adr/0001-tecnologia.md` com a avaliação contra o §2.1 e os critérios do §2.2. Este documento define **capacidades exigidas**, não ferramentas. | Quem implementa responde pela manutenção e conhece a equipe; prescrever ferramenta enviesaria a escolha e transformaria preferência em requisito. As regras (§7) independem de linguagem e são reescritas como funções puras, validadas contra *fixtures* do piloto (ADR-13). | Prescrever uma stack neste documento. **Limite:** a escolha precisa satisfazer o §2.1 e ser **sustentável pela equipe** [D-01] |
| **ADR-02** | **Monólito modular** (pacotes por domínio, um deploy). | Time pequeno, VPS única, transações entre módulos (aprovar etapa → liberar parcela → notificar). | Microserviços: custo operacional sem benefício |
| **ADR-03** | **API por comandos de domínio** substitui a gravação de documento inteiro. O servidor é a **única fonte de regras**. | Elimina a classe inteira de "regras brandas / campos fora do previsto"; permite autorização por ação; torna auditoria semântica | Manter `/api/sincroniza` como API definitiva: cada regra continua um validador de diff |
| **ADR-04** | **Modelo relacional normalizado** para o que tem regra ou consulta (propostas, contratos, parcelas, notas, revisões, documentos). **Campo JSON só** para conteúdo flexível (questionário do pedido, conteúdo da proposta, vista 3D da nota, preferências). | Invariantes por constraint (um coordenador por projeto, sequências, FKs); consultas das rotinas viram SQL; sem "mesclar JSON" | Tudo em documento JSON (como o piloto): invariantes só em código |
| **ADR-05** | **Sem camada de compatibilidade; *cutover* único** (decidido pelo responsável). O sistema novo expõe **somente `/api/v1`** (comandos de domínio) e **não implementa** `/api/estado`, `/api/mudancas` nem `/api/sincroniza`. O piloto continua atendendo o front v39 até existir o front novo; então há **uma** migração de dados e a troca de rota (§16.3). | Portar `sincroniza`, `mescla` e `regras*` (~1.500 linhas) só para sustentar um front que será substituído é custo sem retorno; evita coexistência de dois modelos (documento × relacional) e a classe de bugs entre eles. | Migração incremental coleção a coleção com camada legada: rejeitada. **Custo assumido:** o back só é exercitado por um cliente real no fim — mitigado por testes de cenário por API (`T-E2E`), OpenAPI publicado desde a Fase 0 e front por fatias (§17.3) |
| **ADR-06** | **Todas as regras são duras.** `REGRAS_MODO=registrar` é **removido**. | Com comandos, "alterar fora do previsto" é impossível por construção | Manter modo brando em produção |
| **ADR-07** | **Tempo:** instantes em UTC no banco (tipo de instante com fuso); **datas de negócio** como data de calendário, sem horário, e dias úteis calculados em **`America/Sao_Paulo`**. O servidor DEVE fixar `TZ=America/Sao_Paulo` para as rotinas. | O piloto usa `date.today()` do contêiner (UTC) — a rotina das 06:40 pode ver o "dia" errado [G-09] | Usar hora local do contêiner |
| **ADR-08** | **Identidade por id**, nunca por nome. Registros imutáveis guardam também um **snapshot** (nome, registro profissional) do momento. | `coordLimeira`, `quem`, `autor` por nome quebram com homônimos e renomeações [G-05] | Manter nomes |
| **ADR-09** | **Dinheiro em centavos (inteiro de 64 bits)**, nunca `float`. Arredondamento definido em RN-FIN-08. | O front arredonda para inteiro e o piloto guarda inteiro de reais | `NUMERIC`/`float` |
| **ADR-10** | **Armazenamento de arquivos atrás de uma interface** (`ArmazenamentoArquivos`): implementação inicial em disco (volume Docker); implementação S3-compatível preparada. | VPS única hoje; crescimento de IFC grande exigirá objeto | Caminho de disco espalhado pelo código |
| **ADR-11** | **Integrações por portas e adaptadores** (assinatura eletrônica, pagamento, e-mail, n8n). Cada porta tem adaptador `manual`/`noop` utilizável em produção desde o dia 1. | O piloto já opera assim: "assinatura e 1ª parcela acontecem fora; a Limeira confirma no portal" | Acoplar a um provedor antes de escolhê-lo |
| **ADR-12** | **Auditoria append-only** em tabela própria, com permissões de banco que impedem `UPDATE`/`DELETE`; **outbox transacional** para o n8n. | O piloto grava evento e envia ao n8n fora da transação, com fila parcial | `INSERT` e HTTP no mesmo handler |
| **ADR-13** | **O piloto é o oráculo de comportamento e segue em produção até o *cutover*.** Gerar *fixtures* em `test/fixtures/piloto/` a partir de `dados-demo.json`: **visibilidade por perfil** (quais ids cada pessoa vê), **valores, parcelas, prazos, cronograma e pendências** calculados. O sistema novo é validado contra elas (`T-PAR-*`). Nenhum código do piloto é reaproveitado ou executado pelo sistema novo. | Critério objetivo de equivalência de **regras** sem tradução cega, sem exigir o mesmo formato de resposta | Reescrever sem referência (regressão silenciosa) |

### 2.1 Capacidades exigidas da tecnologia escolhida

Qualquer combinação de linguagem, framework e SGBD é aceita **desde que** entregue as capacidades abaixo. A coluna "Como verificar" diz como o implementador demonstra isso; nenhuma linha prescreve produto.

| # | Capacidade | Requisito relacionado | Como verificar |
|---|---|---|---|
| 1 | **API HTTP/JSON** com contrato descrito em formato aberto (ex.: OpenAPI) gerado a partir do código ou mantido em sincronia no CI | RNF-12 | `docs/openapi.json` versionado; CI quebra se divergir |
| 2 | **Upload/download em *streaming*** (arquivos de até 500 MB), com suporte a `Range` | RNF-02 | Teste com 500 MB e memória estável |
| 3 | **Validação estrita de entrada** que **rejeita campos desconhecidos** | SEG-08, ADR-03 | Teste: campo extra ⇒ erro de validação |
| 4 | **Autorização central, negar-por-padrão** e enumerável | SEG-07 | `T-PERM` percorre todas as rotas registradas; rota sem política falha |
| 5 | **Sessão opaca e revogável** (não basta credencial sem estado: é preciso encerrar todas as sessões de um usuário) | SEG-02 | Teste de revogação |
| 6 | **Configuração por ambiente**, validada na partida (*fail-fast*) | INF-08 | Partida com configuração inválida falha |
| 7 | **SGBD relacional transacional (ACID)** com: transações, **bloqueio pessimista de linha**, `UNIQUE`/`CHECK`/chave estrangeira composta, **índice único parcial**, **campo JSON estruturado**, tipos de **instante com fuso, data sem horário, inteiro de 64 bits e UUID**, comparação de e-mail **sem diferenciar maiúsculas** e **exclusão mútua entre instâncias** (trava consultiva ou equivalente) | §5, RNF-05/06 | Prova de conceito (2.2) |
| 8 | **Migrações versionadas e revisáveis**, compatíveis com a versão anterior da aplicação, executadas por **papel de banco distinto** do da aplicação, com detecção de divergência entre modelo e esquema | RNF-10, SEG-15 | CI aplica do zero e verifica divergência |
| 9 | **Processamento em segundo plano** fora do servidor HTTP, com exclusão mútua entre instâncias; **sem broker/serviço adicional** a menos que justificado (a VPS é compartilhada) | §10 | `T-CONC-06` |
| 10 | ***Outbox* transacional** para integrações; eventos apenas em memória **não** substituem | ADR-12 | Falha após *commit* não perde evento |
| 11 | **Hash de senha moderno** (argon2id, ou scrypt/bcrypt com custo equivalente), com parâmetros registrados | SEG-01 | Revisão do ADR |
| 12 | **Cabeçalhos de segurança**, **limitação de taxa por IP e por e-mail** e **limite de tamanho de corpo** | SEG-05/06/19 | Testes de segurança |
| 13 | **Logs estruturados** (JSON) com identificador de requisição | OP-01 | Amostra de log |
| 14 | **Biblioteca de datas com fuso explícito** e datas de negócio sem horário | ADR-07, §2.3 | Testes de prazo com relógio simulado |
| 15 | **Testes:** execução parametrizada, testes de propriedade, integração contra o **SGBD real**, simulação de concorrência | §15 | Pipeline de CI |
| 16 | **Qualidade estática** (tipagem/lint no nível mais estrito disponível), dependências **travadas** e **varredura de vulnerabilidades** de dependências e imagem | SEG-14/20, INF-10 | CI |
| 17 | **Empacotamento em contêiner** não-root, reprodutível | INF-05 | Build no CI |

### 2.2 Critérios para escolher a tecnologia [D-01] e o acesso a dados [D-16]

1. **Sustentabilidade:** a equipe que vai manter domina a tecnologia; há comunidade e suporte de longo prazo (versão com suporte estendido).
2. **Prova de conceito de um dia**, antes do fim da Fase 0, demonstrando: **(a)** aprovação concorrente (`T-CONC-01`) com bloqueio de linha; **(b)** índice único parcial e restrição `CHECK` criados por migração; **(c)** *streaming* de 500 MB com memória estável; **(d)** rota sem política de autorização falhando por padrão.
3. **Acesso a dados a serviço do §5**, não o contrário: o que a ferramenta de acesso a dados não declarar (índices parciais, restrições, gatilhos) vai em **SQL explícito** dentro da migração. **Proibida** a criação/alteração automática de esquema em produção.
4. **Consumo de memória e CPU** compatível com VPS compartilhada (RNF-03, INF-04).
5. **Isolamento das regras:** `dominio/` não depende de framework, acesso a dados nem relógio (§11.3), de modo que trocar uma peça não obrigue a reescrever regras.
6. **Neutro quanto ao front:** compartilhar linguagem com o front é **vantagem**, nunca requisito.

### 2.3 Armadilhas de implementação (independentes de linguagem)

| Tema | Regra |
|---|---|
| **Datas** | Data de negócio é **data de calendário, sem horário nem fuso**; não usar um tipo de data-e-hora para ela. O protótipo (JavaScript) usa o truque de fixar meio-dia para fugir de deslocamentos de fuso: reproduzir a **semântica** (dia de calendário), não o truque. Nenhum acesso ao relógio do sistema fora de `infra/` (o `Clock` é injetado) |
| **Dinheiro** | Inteiros de centavos; **nunca** ponto flutuante. Clientes JSON em JavaScript perdem precisão acima de 2^53: **ids e valores grandes trafegam como texto** quando puderem exceder isso |
| **Arredondamento** | A referência é o protótipo: `.5` arredonda **para cima** (valores positivos). Encapsular em **uma** função para não haver variação entre pontos de uso (algumas linguagens arredondam `.5` para o par mais próximo) |
| **Memória e I/O** | Nada intensivo ou bloqueante no caminho HTTP: zip, SHA-256 e arquivos grandes em *streaming*; *parse* de JSON limitado por tamanho (SEG-19) |
| **Estado e instâncias** | Executar **≥ 2 instâncias**; **proibido estado em memória** que afete regra (sessão, cache de permissão, contadores de limite): tudo no banco |
| **Falhas assíncronas** | Erro não tratado em tarefa assíncrona/processo registra e **encerra** o processo (o orquestrador reinicia); nenhuma tarefa solta |
| **JSON** | Ordem de chaves **não** é contrato; comparar documentos por conteúdo normalizado (testes de paridade `T-PAR-*`) |

---

## 3. Requisitos funcionais por módulo

Cada RF aponta as regras detalhadas na seção 7.

### M1 — Identidade e acesso
- **RF-ACE-01** Login por e-mail + senha; sessão em cookie `HttpOnly`/`Secure`/`SameSite=Lax`, 72 h; sair encerra a sessão no servidor. `[PILOTO]`
- **RF-ACE-02** Sem cadastro público: acesso por **convite de uso único** (72 h) que serve também para "esqueci a senha". `[PILOTO]`
- **RF-ACE-03** Bloqueio de 15 min após 5 senhas erradas; senha ≥ 10 caracteres com letras e números. `[PILOTO]`
- **RF-ACE-04** Reenvio de convite pelo Master (do mesmo lado). `[PILOTO]`
- **RF-ACE-05** Páginas de entrar / criar senha / esqueci (identidade visual da Limeira). `[PILOTO]`
- **RF-ACE-06** Desativar pessoa encerra todas as sessões dela. `[PILOTO]`
- **RF-ACE-07** MFA (TOTP) para perfis da Limeira — **DEVERIA** (Fase 8) `[NOVO]` [D-07]

### M2 — Cadastros
- **RF-CAD-01** Clientes (CNPJ, nome fantasia, razão social, cidade, domínio de e-mail). RN-CAD-02
- **RF-CAD-02** Equipe da Limeira (funcionários) e **projetistas** (cadastro separado, sem conta). RN-CAD-04
- **RF-CAD-03** Pessoas do cliente e **atribuição por projeto** (`coord` | `ver`). RN-CAD-03, RN-CAD-06
- **RF-CAD-04** Preferências de aviso por pessoa (`email`, `whats`, `pend`, `rev`, `resp`) e foto/telefone editáveis pela própria pessoa. `[PILOTO]`
- **RF-CAD-05** E-mails de contrato (`contratoEmails`: nome + e-mail por cliente, usados para envio do contrato). `[PILOTO]`

### M3 — Pedidos de proposta
- **RF-PED-01** Cliente (Master/Financeiro) envia pedido (questionário em 7 passos). Imutável depois de enviado. RN-PRO-01
- **RF-PED-02** Limeira responde em **2 d.u.** com proposta ou **"fora do escopo"** (e-mail ao cliente com o texto). RN-PRO-02

### M4 — Propostas
- **RF-PRO-01** Limeira (Master) cria proposta a partir de um pedido (e, `[NOVO]`, também **sem pedido**). RN-PRO-03
- **RF-PRO-02** Cliente (Master) **aprova** escolhendo o plano (Lite/Full/Ultra) ou **pede ajustes**. RN-PRO-05
- **RF-PRO-03** Limeira revisa (R01, R02…), **renova validade** (7/15/30 dias) e liga/desliga **Não importunar**. RN-PRO-06..08
- **RF-PRO-04** Proposta em HTML próprio servida **isolada** (CSP `sandbox`). RN-DOC-04
- **RF-PRO-05** Proposta aprovada é **congelada**. RN-PRO-09

### M5 — Contratação
- **RF-CTR-01** Fluxo: `contrato → assinatura → pagamento (1ª parcela) → início do projeto`. RN-CTR-01
- **RF-CTR-02** Envio/reenvio do contrato (PDF) pela Limeira; versões anteriores guardadas. RN-CTR-02..06
- **RF-CTR-03** Assinatura (Master do cliente) com prazo; pedido de alteração; resposta sem alterar. RN-CTR-03..05
- **RF-CTR-04** Cobrança da 1ª parcela e confirmação de pagamento. RN-FIN-02..03
- **RF-CTR-05** Cancelar contratação (Master Limeira). RN-CTR-09
- **RF-CTR-06** Iniciar projeto (cria projeto, cronograma, vínculos). RN-CTR-10

### M6 — Projetos
- **RF-PRJ-01** Cronograma de 5 etapas, previsão, atraso e **tempo aguardando o cliente** calculados no servidor. RN-PRZ-03
- **RF-PRJ-02** **Replanejamento** proposto pelo coordenador, aprovado pelo Gerente, com **ciência do cliente** quando muda a entrega final. RN-PRJ-03
- **RF-PRJ-03** **Cancelamento** (Master Limeira). RN-PRJ-04
- **RF-PRJ-04** Coordenação (Limeira e cliente) e responsáveis por disciplina. RN-CAD-05..06
- **RF-PRJ-05** **Registro do projeto** (log) append-only e feed de atualizações. RN-PRJ-06
- **RF-PRJ-06** Painéis "a vez de quem" (pendências do cliente / entregas da Limeira) calculados no servidor. `[FRONT]` → `GET /projetos/{id}/pendencias`

### M7 — Etapas, revisões do modelo e aprovações
- **RF-APR-01** Revisões **P** do modelo (IFC) compartilhadas pela Limeira, sempre para aprovação do cliente. RN-APR-02
- **RF-APR-02** Aprovar etapa / **solicitar ajustes** (coordenador do cliente). RN-APR-04..05
- **RF-APR-03** Publicação da versão **C** e do conjunto **A2**. RN-APR-06..07
- **RF-APR-04** Estudo preliminar sem aprovação do cliente (publica a Limeira). RN-APR-08
- **RF-APR-05** Relógio de prazos (aprovação do cliente e respostas da Limeira) com **espera descontada**. RN-PRZ-02

### M8 — Notas
- **RF-NOT-01** Criar, responder, atender na próxima revisão, encerrar. RN-NOT-*
- **RF-NOT-02** Notas de modelo (com vista 3D, GUIDs IFC, corte) e de **prancha** (âncora no PDF). RN-NOT-09
- **RF-NOT-03** Importar/exportar **BCF 2.1/3.0** (`.bcfzip`) — `[NOVO]` no servidor (Fase 7); hoje no navegador.

### M9 — Documentos, pranchas e arquivos
- **RF-DOC-01** Upload de arquivos (IFC, PDF, DWG, anexos) até 500 MB com SHA-256. RN-DOC-01
- **RF-DOC-02** Documentos do Estudo preliminar (briefing, `REQ-…` do cliente, `LIM-…` da Limeira) com conferência da Limeira. RN-APR-08
- **RF-DOC-03** Conjuntos de pranchas por disciplina e revisão; zip por conjunto. RN-DOC-05
- **RF-DOC-04** Documentos complementares por categoria. RN-DOC-07
- **RF-DOC-05** **Pasta completa do projeto** (zip com manifesto SHA-256, registro e autoria). RN-DOC-06
- **RF-DOC-06** Download só "conta" quando o arquivo chega inteiro; abrir no leitor **não** conta. RN-DOC-03

### M10 — Financeiro
- **RF-FIN-01** 3 parcelas, liberação, cobrança, comprovante, confirmação/devolução. RN-FIN-01..03
- **RF-FIN-02** **Gate** da etapa executivo pelo pagamento da parcela 2. RN-FIN-05
- **RF-FIN-03** Pausa derivada por parcela vencida; bloqueio de novas propostas/contratos por parcela em aberto em projeto arquivado. RN-FIN-04, RN-FIN-06
- **RF-FIN-04** Visão "marcos de pagamento" para Master e Financeiro. RN-VIS-04

### M11 — Conclusão
- **RF-ARQ-01** Entrega final completa registrada pelo servidor. RN-ARQ-01
- **RF-ARQ-02** Arquivamento automático (60 dias) ou por downloads completos; lembrete por e-mail. RN-ARQ-02

### M12 — Notificações, auditoria e integrações
- **RF-NTF-01** Sininho (avisos por pessoa), e-mail (convites/senha/lembretes) e webhooks n8n com fila de reenvio. Seção 9
- **RF-AUD-01** Auditoria completa e consultável pelo Master da Limeira. Seção 9
- **RF-INT-01** Portas de assinatura eletrônica e pagamento com adaptadores `manual`, `provedor` e `simulada`. RN-CTR-11

### M13 — Administração
- **RF-ADM-01** CLI administrativa (comando executável no contêiner): primeiro Master, cliente, pessoa, projetista, convite, resumo; `importar-demo` **somente** fora de produção. `[PILOTO]`

---

## 4. Perfis, papéis e matriz de permissões

### 4.1 Perfis

| Lado | Perfil | Tem conta? | Resumo |
|---|---|---|---|
| Limeira | `master` | Sim (`@limeira.eng.br`) | Tudo, inclusive valores. Cadastra clientes/equipe/pessoas, emite propostas/contratos, cancela projetos, confirma pagamentos. Coordena qualquer projeto |
| Limeira | `gerencia` | Sim (`@limeira.eng.br`) | Acompanha todos os projetos; **aprova/recusa replanejamento**; não vê valores; "adiciona pessoas" só se autorizado pelo Master |
| Limeira | `equipe` (rótulo "Coordenador da Limeira") | Sim (`@limeira.eng.br`) | Coordena **os projetos em que é `coordLimeira`**; nos demais, só consulta |
| Limeira | `projetista` | **Não** | Assina documentos; nome aparece ao cliente só nos documentos; contato nunca |
| Cliente | `master` | Sim (domínio da empresa) | Gerencia pessoas; **único que aprova proposta, assina contrato e pede alteração**; vê valores |
| Cliente | `gerencia` | Sim | Acompanha todos os projetos da empresa, só leitura; sem valores |
| Cliente | `financeiro` | Sim | Propostas (leitura), marcos de pagamento, envia comprovante; vê valores; não aprova |
| Cliente | `equipe` | Sim | Só os projetos atribuídos; papel por projeto `coord` ou `ver` |

**Papel no projeto (cliente)** `[PILOTO+FRONT]`: `master` → `coord` se atribuído, senão `ver`; `gerencia` → sempre `ver`; `financeiro` → nenhum papel (sem ações no projeto); `equipe` → o atribuído. **Apenas `master` e `equipe` podem ser `coord`; um coordenador por projeto** (RN-CAD-06).

### 4.2 Matriz de permissões por ação

Legenda: ✅ pode · ❌ não pode · 🔶 condicional (ver nota). **L** = Limeira, **C** = cliente. "Coord" = coordenador do projeto daquele lado.

| Ação | L-Master | L-Gerência | L-Coord (do projeto) | L-Coord (outros) | C-Master | C-Gerência | C-Financeiro | C-Equipe `coord` | C-Equipe `ver` |
|---|---|---|---|---|---|---|---|---|---|
| Cadastrar cliente / editar | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Cadastrar equipe / projetista | ✅ | 🔶¹ | ❌ | ❌ | — | — | — | — | — |
| Cadastrar pessoas do cliente | ✅ | ❌ | ❌ | ❌ | ✅ | 🔶¹ | ❌ | ❌ | ❌ |
| Enviar pedido de proposta | — | — | — | — | ✅ | ❌ | ✅ | ❌ | ❌ |
| Ver propostas | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Criar / revisar / renovar proposta | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Aprovar proposta / pedir ajustes | — | — | — | — | ✅ | ❌ | ❌ | ❌ | ❌ |
| Enviar / reenviar contrato, cancelar contratação | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Assinar contrato / pedir alteração | — | — | — | — | ✅² | ❌ | ❌ | ❌ | ❌ |
| Registrar cobrança, confirmar/devolver pagamento | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Enviar comprovante | — | — | — | — | ✅ | ❌ | ✅ | ❌ | ❌ |
| Iniciar projeto | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Cancelar projeto | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Mudar coordenação da Limeira | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |
| Mudar coordenação do cliente | — | — | — | — | ✅ | ❌ | ❌ | ❌ | ❌ |
| Publicar revisão P / C / conjuntos / documentos | ✅ | ❌ | ✅ | ❌ | — | — | — | — | — |
| Propor replanejamento | ✅³ | ❌ | ✅ | ❌ | — | — | — | — | — |
| Aprovar/recusar replanejamento | 🔶⁴ | ✅ | ❌ | ❌ | — | — | — | — | — |
| Registrar ciência do replanejamento | — | — | — | — | ✅ | ❌ | ❌ | ✅ | ❌ |
| Criar / responder / encerrar nota | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Aprovar etapa / solicitar ajustes | — | — | — | — | 🔶⁵ | ❌ | ❌ | ✅ | ❌ |
| Enviar arquivo no projeto | ✅ | ❌ | ✅ | ❌ | 🔶⁶ | ❌ | 🔶⁶ | ✅ | ❌ |
| Ver projeto / baixar arquivos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅⁷ | 🔶⁸ | 🔶⁸ |
| Ver valores (contrato, parcelas) | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Ver auditoria (`/eventos`) | ✅ | ❌ | ❌ | ❌ | — | — | — | — | — |

¹ Só **adiciona** (nunca Master, nunca concede o próprio poder de adicionar), e só se o Master marcou `adicionaPessoas`. Gerência da Limeira **não** cadastra pessoas do cliente. `[PILOTO]`
² Só se for signatário pendente e o prazo não venceu. ³ Master é coordenador implícito de todos os projetos. `[PILOTO: _coord_limeira]`
⁴ Master decide **apenas se não houver Gerente ativo**; e **nunca** o próprio pedido. ⁵ Master só aprova **se for o `coord` do projeto**. `[PILOTO: _coord_cliente]`
⁶ Master/Financeiro enviam **comprovantes**; Master também envia se for `coord`. ⁷ Ver como projeto: ver `[D-02]`. ⁸ Só os projetos atribuídos.

> **Implementação:** a matriz DEVE ser código de uma só função (`pode(usuario, acao, recurso)`) coberta por **teste de tabela** (`T-PERM-*`), não condicionais espalhadas pelos handlers.

---
## 5. Modelo de dados

### 5.1 Convenções

- **SGBD relacional** que cumpra o §2.1 (item 7). Tipos lógicos usados abaixo: `instante` (com fuso, gravado em UTC), `data` (calendário, sem horário), `inteiro64`, `uuid`, `json` (campo estruturado) e `texto sem distinção de maiúsculas` (e-mail). Busca textual por similaridade (o piloto usa uma extensão do SGBD para isso) é **desejável**, não obrigatória.
- **PK textual com código humano** onde o código aparece em tela/URL: `pedidos` (`PED-AAAA-NNN`), `propostas` (`PROP-AAAA-NNN`), `projetos` (`^\d{3,6}$`), `clientes` (`c<n>`, formato do piloto). **UUID** nas demais.
- Toda tabela editável: `criado_em instante`, `atualizado_em instante`, `versao int` (bloqueio otimista).
- **Sem exclusão física** de negócio: `ativo`/`removido_em`. Exceções: sessões, convites vencidos, avisos (o destinatário pode dispensar).
- **Dinheiro:** `inteiro64` em **centavos**. **Datas de negócio:** `data`. **Instantes:** `instante` em UTC.
- **Snapshots:** registros imutáveis (log, notas, respostas, assinatura de documentos) guardam `*_id` **e** `*_nome` (+ `*_registro` quando profissional) do momento.
- Nomes de tabela e coluna em português, `snake_case`, sem acento.

### 5.2 Entidades

#### Identidade e cadastros
| Tabela | Colunas principais | Constraints / índices |
|---|---|---|
| `clientes` | `id`, `cnpj` (14 alfanuméricos, canônico sem máscara), `razao_social`, `nome_fantasia`, `cidade`, `dominio` (texto sem distinção de maiúsculas), `desde`, `ativo` | `UNIQUE(cnpj)`, `UNIQUE(dominio)`; `dominio` não pode estar em `dominios_gratuitos`; `cnpj` imutável (trigger) |
| `usuarios` | `id`, `ambiente` (`limeira`\|`cliente`), `cliente_id`, `nome`, `email` (texto sem distinção de maiúsculas), `tel`, `foto_arquivo_id`, `perfil`, `ativo`, `adiciona_pessoas`, `registro_profissional`, `preferencias_aviso` json, `senha_hash`, `convite_hash`, `convite_expira`, `tentativas`, `bloqueado_ate`, `ultimo_login` | `UNIQUE(email)` global; `CHECK((ambiente='cliente') = (cliente_id IS NOT NULL))`; `CHECK perfil IN (...)` por ambiente; limeira só `@dominio_limeira` |
| `projetistas` | `id`, `nome`, `formacao`, `registro` (CAU/CREA), `email`, `ativo` | `UNIQUE(lower(nome))`; **sem** relação com `usuarios` |
| `sessoes` | `id` (sha-256 do token), `usuario_id`, `criada`, `expira`, `ip`, `agente` | índice em `usuario_id`; limpeza diária |
| `atribuicoes_projeto` | `projeto_id`, `usuario_id`, `papel` (`coord`\|`ver`) | `PK(projeto_id, usuario_id)`; **`UNIQUE(projeto_id) WHERE papel='coord'`**; gatilho: `coord` só para perfil `master`\|`equipe` do mesmo cliente, ativo |
| `contato_emails_contrato` | `cliente_id`, `nome`, `email` | `UNIQUE(cliente_id, email)` |
| `dominios_gratuitos` | `dominio` | seed com a lista do piloto (`regras.DOMINIOS_GRATUITOS`) — editável por migração |

#### Comercial e contratação
| Tabela | Colunas principais | Constraints / índices |
|---|---|---|
| `pedidos` | `id`, `cliente_id`, `criado_por`, `criado_em`, `dados` json (questionário), `proposta_id`, `fora_escopo` json `{em, por, msg}` | imutável após insert (trigger `BEFORE UPDATE` só permite `proposta_id`, `fora_escopo`) |
| `propostas` | `id`, `cliente_id`, `pedido_id`, `obra`, `local`, `area_m2`, `emissao`, `dias_validade`, `plano_padrao`, `preco_m2` json `{Lite,Full,Ultra}` (centavos), `status` (`aberta`\|`revisao`\|`aprovada`), `rev` (0 = original), `plano`, `aprovada_em`, `aprovada_por`(+nome), `obs_aprovacao`, `ajustes_motivo`, `ajustes_em`, `ajustes_por`, `nova_versao_prazo`, `nao_importunar` json, `contratacao_cancelada` json, `projeto_id`, `arquivo_html_id`, `conteudo` json, `mensagem`, `criado_por` | `UNIQUE(projeto_id)`; **trigger de congelamento** (RN-PRO-09); `status` "expirada" **não é coluna** (derivado) |
| `proposta_revisoes` | `proposta_id`, `rev`, `emitida_em`, `mudancas`, `ajuste_atendido`, `snapshot` json | `PK(proposta_id, rev)`; append-only |
| `proposta_renovacoes` | `proposta_id`, `em`, `expirou_em`, `emissao_anterior`, `dias_validade_anterior`, `msg` | append-only |
| `contratos` | `proposta_id` (PK), `valor_centavos`, `prazo_envio`, `enviado_em`, `prazo_assinatura`, `envelope`, `assinado_em`, `alteracao` json `{em, por_id, por_nome, texto}`, `modo` (`manual`\|`provedor`\|`simulada`) | 1:1 com proposta aprovada |
| `contrato_versoes` | `proposta_id`, `n`, `arquivo_id`, `enviado_em`, `motivo`, `atual` | `PK(proposta_id, n)`; uma `atual` |
| `contrato_signatarios` | `proposta_id`, `versao_n`, `usuario_id`, `nome`, `email`, `lado`, `assinado_em` | |
| `contrato_respostas` | `proposta_id`, `pedido` json, `em`, `por_id`, `por_nome`, `texto` | resposta "sem alterar" |
| `parcelas` | `proposta_id`, `projeto_id`, `n` (1..3), `percentual`, `valor_centavos`, `liberada_em`, `pago_em`, `forma` | `PK(proposta_id, n)`; `percentual` **congelado** do contrato (default 40/30/30); soma = 100; `Σ valor = contrato.valor` |
| `cobrancas` | `id` (`COB-…`), `proposta_id`, `parcela_n`, `valor_centavos`, `emitida_em`, `vence_em`, `pix`, `boleto`, `provedor_ref`, `substitui_id`, `cancelada_em` | nova cobrança **preserva** as anteriores |
| `comprovantes` | `id`, `proposta_id`, `parcela_n`, `arquivo_id`, `enviado_por`, `enviado_em`, `situacao` (`enviado`\|`confirmado`\|`devolvido`), `devolvido_em`, `motivo` | |

#### Projetos
| Tabela | Colunas principais | Constraints / índices |
|---|---|---|
| `projetos` | `id`, `cliente_id`, `proposta_id`, `obra`, `local`, `plano`, `area_m2`, `inicio`, `coord_limeira_id`, `valor_centavos`, `cancelado` json `{em, por_id, por_nome, motivo}`, `arquivado` json `{em, motivo, por}`, `entrega_completa_em`, `versao` | `UNIQUE(proposta_id)`; `coord_limeira_id` → perfil `master`\|`equipe` ativo (gatilho) |
| `projeto_responsaveis` | `projeto_id`, `disciplina`, `usuario_id`\|`projetista_id`, `nome`, `registro` | por disciplina do plano |
| `projeto_etapas` | `projeto_id`, `ordem` (1..5), `nome`, `ini`, `fim`, `real_ini`, `real_fim` | `ini`/`fim` só mudam por replanejamento aprovado (trigger) |
| `projeto_fases` | `projeto_id`, `fase`, `aprovada_em`, `aprovada_por`, `prazo_aprovacao`, `resp_acao` (`aprovar`\|`recusar`), `resp_obs`, `resp_em`, `resp_por`, `resp_notas` json | aprovação **irreversível** (trigger) |
| `replanejamentos` | `id`, `projeto_id`, `status` (`pendente`\|`aprovado`\|`recusado`), `proposto_por`, `proposto_em`, `motivo`, `etapas` json `[{nome,ini,fim,iniNovo,fimNovo}]`, `decidido_por`, `decidido_em`, `resposta`, `fim_antes`, `fim_novo`, `pede_ciencia`, `ciencia` json | `UNIQUE(projeto_id) WHERE status='pendente'` |
| `modelo_revisoes` | `id`, `projeto_id`, `fase`, `cod` (`P01`/`C01`), `data`, `estado` (`compartilhada`\|`publicada`), `para_aprovacao`, `origem_cod`, `itens` json, `imagem_arquivo_id`, `criado_por` | `UNIQUE(projeto_id, fase, cod)`; **nunca apagada**; `publicada` imutável |
| `modelo_revisao_ifc` | `revisao_id`, `arquivo_id`, `disciplina` | |
| `notas` | `id`, `projeto_id`, `seq`, `codigo` (`2612-0001`), `tipo`, `titulo`, `obs`, `autor_id`, `autor_nome`, `data`, `da_limeira`, `status`, `fase`, `rev_cod`, `prancha_cod`, `prancha_titulo`, `marcada_em` (antigo `pedido`), `atendida_em_rev`, `encerrada_em`, `encerrada_por`, `foto_arquivo_id`, `origem` json (BCF), `vista` json (`vp`, `sel`, `elemento`, `ocultas`, `camadas`, `corte {n,c}`, `guids[]`, `pdf {pag,x,y,w,h}`) | `UNIQUE(projeto_id, seq)`; conteúdo imutável (trigger); **sem DELETE** |
| `nota_respostas` | `nota_id`, `ordem`, `autor_id`, `autor_nome`, `data`, `texto`, `cliente` | append-only |
| `documentos` | `id`, `projeto_id`, `grupo` (`preliminar`\|`complementar`\|`executivo_ld`), `categoria`, `cod`, `nome`, `rev`, `estado`, `data`, `resp_nome`, `resp_registro`, `resp_tipo`/`resp_id`, `pendente`, `aprov_limeira` (`pendente`\|`aprovado`\|`devolvido`), `prazo_limeira`, `devolvido_em`, `motivo_devolucao` | `UNIQUE(projeto_id, cod, rev)` |
| `documento_arquivos` | `documento_id`, `arquivo_id` | |
| `conjuntos_pranchas` | `id`, `projeto_id`, `disciplina`, `rev`, `estado` (`S3`\|`A2`), `data`, `resp_nome`, `resp_registro`, `declaracao` json `{por, em, origem}` | `UNIQUE(projeto_id, disciplina, rev)`; vigente = maior `rev`; histórico preservado |
| `pranchas` | `conjunto_id`, `cod`, `titulo`, `arquivo_id` | `UNIQUE(conjunto_id, cod)` |
| `projeto_log` | `id` bigserial, `projeto_id`, `ts`, `lado`, `usuario_id`, `quem`, `tipo`, `texto` | **append-only** (trigger/permissão) |
| `projeto_atualizacoes` | `projeto_id`, `data`, `texto` | gerado pelo sistema |
| `projeto_consultas` | `projeto_id`, `tipo` (`acesso`\|`aberto`\|`baixado`), `chave`, `usuario_id`, `ts` | alimenta "baixados"/"abertos"/"acessos" |

#### Arquivos, eventos e avisos
| Tabela | Colunas principais | Constraints / índices |
|---|---|---|
| `arquivos` | `id`, `nome`, `mime`, `tamanho`, `sha256`, `cliente_id`, `projeto_id`, `vinculo_tipo`, `vinculo_id`, `rotulo`, `enviado_por`, `enviado_em`, `storage_key`, `situacao` (`pendente`\|`vinculado`\|`orfao`), `removido_em` | índices em `(projeto_id)`, `(vinculo_tipo, vinculo_id)`, `(cliente_id)`; **órfãos** (`pendente` > 24 h) coletados por rotina |
| `eventos` | `id` bigserial, `quando`, `usuario_id`, `tipo`, `entidade`, `entidade_id`, `cliente_id`, `resumo`, `detalhes` json, `ip`, `request_id` | **append-only**; índices `(quando)`, `(tipo)`, `(cliente_id)` |
| `outbox` | `id`, `evento_id`, `destino`, `tentativas`, `proxima_tentativa`, `entregue_em`, `erro` | usada por n8n; reenvio com *backoff* |
| `avisos` | `id`, `para` (lista de perfis), `autor`, `data`, `titulo`, `ctx`, `projeto_id`, `cliente_id` | avisos da empresa (parcela liberada, aprovação por outra pessoa) |
| `avisos_lidos` | `usuario_id`, `aviso_chave`, `lido_em` | substitui `prefs.lidas` |
| `feriados` | `data`, `nome`, `ambito` | opcional [D-03] |
| `sequencias` | `nome`, `ano`, `ultimo` | ids `PED-`, `PROP-`, `ENV-`, `COB-`, código de projeto; incremento **atômico** (atualização atômica com bloqueio de linha, devolvendo o valor) |
| `mudancas` | `seq` bigserial, `entidade`, `entidade_id`, `cliente_id`, `quando` | **cursor global** que alimenta `GET /mudancas?cursor=` (8.3) |

### 5.3 Invariantes que o banco DEVE garantir (além do código)

1. Cliente nunca referencia entidade de outro cliente (FKs compostas `(id, cliente_id)` em projetos/propostas/arquivos).
2. Um coordenador por projeto; um replanejamento pendente por projeto; um contrato por proposta; um projeto por proposta.
3. `usuarios.ambiente`/`cliente_id` coerentes; e-mail único global; e-mail de funcionário da Limeira no domínio da Limeira.
4. `eventos`, `projeto_log`, `nota_respostas`, `proposta_revisoes`, `proposta_renovacoes`: **sem UPDATE/DELETE** (revogar privilégios do usuário da aplicação; usar trigger como defesa extra).
5. Aprovação de fase e revisões publicadas **imutáveis**; notas sem `DELETE`.
6. Soma das parcelas = valor do contrato.

### 5.4 Migração de dados do piloto

O piloto guarda `registros(colecao, id, cliente_id, dados json, versao, removido)`. A migração (script `scripts/migra-piloto`, idempotente, com `--dry-run`) DEVE:

- ler `registros` + `usuarios` + `arquivos` + `eventos` + `versoes`;
- mapear coleções → tabelas (Anexo 18.4), **resolvendo nomes → ids** (`coordLimeira`, `autor`, `quem`, `aprovPor`, `resp`);
- converter reais inteiros → centavos; datas ISO → `date`;
- **preservar** `versoes` em tabela de arquivo (`legado_versoes`) para auditoria;
- relatar **todo** registro que não migrou (nunca descartar silenciosamente);
- **continuar as `sequencias`** (`PED-`, `PROP-`, `ENV-`, `COB-`, código de projeto) a partir do **maior valor existente** no piloto, sem reutilizar nenhum identificador;
- **preservar os UUIDs dos arquivos** (`/api/arquivos/<uuid>` aparece dentro de documentos) e as chaves de armazenamento, copiando os binários sem recodificar e conferindo SHA-256;
- **não migrar sessões nem convites pendentes**: todos entram de novo; convites pendentes são **reemitidos** após o corte;
- **senhas:** reaproveitar os *hashes* argon2 do piloto **somente se** o verificador do sistema novo os validar (formato PHC; **testar em ensaio**); caso contrário, forçar redefinição por convite;
- ser **reexecutável**: roda várias vezes sobre *dumps* novos (ensaios) e **uma** vez, definitivamente, no *cutover*;
- rodar sobre um **dump real** em cada ensaio, com conferência de contagens e dos totais financeiros (`T-MIG-*`). O procedimento completo está no §16.3.

---

## 6. Máquinas de estado

### 6.1 Proposta

```
            ┌────────────── renovar (só se expirada) ──────────────┐
            ▼                                                      │
 [aberta] ──(now > emissao+dias_validade)──► (expirada — derivado) ┘
   │  ▲
   │  └──── nova revisão R(n+1) da Limeira ◄─────────────┐
   │ pedir ajustes (Master cliente)                      │
   ▼                                                     │
 [revisao] ──(Limeira revisa em ≤2 d.u.)─────────────────┘
   │
 aprovar (Master cliente, escolhe plano)
   ▼
 [aprovada]  ──► CONGELADA (RN-PRO-09) ──► contratação (6.2)
```
`expirada` é **derivado na leitura** (`aberta` ∧ hoje > emissão + `dias_validade` dias **corridos**); não exige rotina.

### 6.2 Contratação (derivada do contrato/parcela; `proposta.status='aprovada'`, sem `projeto_id`, sem `contratacao_cancelada`)

| Etapa | Condição | Vez | Prazo |
|---|---|---|---|
| `contrato` | sem `contratos.enviado_em` | Limeira | `prazo_envio` = aprovação + **1 d.u.** |
| `assinatura` | enviado e sem `assinado_em` | Cliente (ou Limeira se vencida / alteração pendente / signatário inválido) | `prazo_assinatura` = envio + **3 d.u.** |
| `pagamento` | assinado e 1ª parcela sem `pago_em` | Cliente (Limeira se vencida) | `vence_em` = cobrança + **3 d.u.** |
| `inicio` | 1ª parcela paga | Limeira | pagamento + **2 d.u.** |

Saídas: **projeto iniciado** (sucesso) ou **contratação cancelada** (Master Limeira, nas 3 primeiras etapas). `bloqueado` (FIN-04) impede `contrato`/reenvio sem 1ª parcela paga.

### 6.3 Etapa do projeto (`preliminar → conceitual → basico → executivo`)

```
 [indisponível] ─(etapa anterior aprovada ∧ sem parcela-gate pendente)─► [disponível]
      │                                                                    │
      │      Limeira compartilha revisão P (sempre para aprovação)         ▼
      │                                                            [em aprovação]
      │        ┌──────── Solicitar ajustes (cliente) ─────────────────────┤
      │        ▼                                                          │ Aprovar (cliente, sem nota aberta)
      │  [ajustes solicitados]──nova revisão P (reinicia relógio)────────►│
      │                                                                    ▼
      │                                                              [aprovada] ──► Limeira publica C (≤2 d.u.)
      └─ preliminar: sem aprovação do cliente; a Limeira "publica" (RN-APR-08)
```
- `executivo`: o "conjunto" (pranchas) faz o papel da revisão; após aprovada, Limeira publica **A2** (≤2 d.u.).
- Aprovação **nunca é desfeita** (RN-APR-04).

### 6.4 Nota (campo `status` + **vez**)

| Status | Significado | **Vez** | Quem passa para este status |
|---|---|---|---|
| `aberta` | Nota do cliente aguardando a Limeira; ou nota da Limeira já respondida pelo cliente | `lim` | criação pelo cliente; resposta do cliente (de `respondida`/`atendida`) |
| `respondida` | Limeira respondeu (ou perguntou): aguarda o cliente | `cli` | resposta da Limeira (de `aberta`); criação de nota da Limeira com pergunta |
| `enviada` | Limeira marcou "**atender na próxima revisão**" | `lim` | Limeira (de `aberta`) |
| `atendida` | Nova revisão traz a correção: aguarda conferência do cliente | `cli` | Limeira, ao compartilhar a revisão (de `enviada`) |
| `encerrada` | Fim | `fim` | cada lado encerra **as próprias** notas (RN-NOT-06) |

Tabela de transições (**normativa**, `[PILOTO: regras_projeto.TRANS_*]`, com ajuste [G-06]):

| Destino | Origens permitidas — **Limeira** | Origens permitidas — **Cliente** |
|---|---|---|
| `respondida` | `aberta` | — |
| `enviada` | `aberta` | ~~`aberta`,`respondida`,`atendida`~~ **não permitido** (o piloto aceita pela API mas a UI nunca oferece) |
| `atendida` | `enviada` | — |
| `aberta` | — | `respondida`, `atendida` |
| `encerrada` | `aberta` | `aberta`, `respondida`, `atendida` |

Nota **não encerrada** (`aberta`, `respondida`, `enviada`, `atendida`) **impede aprovar** a etapa de modelo (RN-APR-04). No **executivo**, só `aberta`/`respondida` de pranchas impedem.

### 6.5 Revisão do modelo / conjunto

| Objeto | Estados | Observação |
|---|---|---|
| `modelo_revisoes` | `compartilhada` (P) → `publicada` (C) | C **nasce** de uma P aprovada, com `origem_cod` e **os mesmos IFC**. P superada deixa de aceitar notas; C nunca aceita |
| `conjuntos_pranchas` | `S3` (para análise) → `A2` (liberado para a obra) | A2 só depois do executivo aprovado, mesmas folhas, com `declaracao` |
| `documentos` (do cliente, `REQ-…`) | `pendente` → `aprovado` \| `devolvido` → (novo envio) `pendente` | Limeira confere em **2 d.u.** |

### 6.6 Parcela / cobrança

```
 [prevista] ─(evento libera)─► [liberada] ─(Limeira registra cobrança)─► [cobrada]
                                                  ▲                          │
              nova cobrança (vencida) ────────────┘        comprovante enviado (cliente)
                                                                             ▼
                                                      [comprovante enviado] ──confirmar──► [paga]
                                                                             └─devolver──► [cobrada] (cliente reenvia)
```
Liberação: **P1** = `projetos.inicio`; **P2** = aprovação do `basico`; **P3** = aprovação do `executivo`. Vencimento = cobrança + **3 d.u.** Parcela **vencida sem pagamento** ⇒ **pausa** (RN-FIN-06).

### 6.7 Replanejamento

`pendente` → `aprovado` | `recusado`. Aprovado e `fim_novo ≠ fim_antes` ⇒ `pede_ciencia=true` ⇒ cliente registra `ciencia`. Recusado **não** é visível ao cliente. Novo replanejamento só quando não há `pendente`.

### 6.8 Projeto

`ativo` → `arquivado` (`prazo` \| `downloads`) · `ativo` → `cancelado` (**implica arquivado**) · estados finais irreversíveis.

---
## 7. Regras de negócio (catálogo normativo)

> Todas as regras abaixo são **duras** (recusam a operação com `409`/`403`/`422` e mensagem em pt-BR). Cada uma DEVE ter ao menos um teste (`T-RN-<id>`). A coluna **Origem** diz onde a regra existe hoje.

### 7.1 Isolamento e visibilidade (VIS)

| ID | Regra | Origem |
|---|---|---|
| RN-VIS-01 | O cliente **só lê e só gera** dados do próprio `cliente_id`. Documento de outra empresa ⇒ `404` genérico ("não encontrado ou sem acesso"). **Nenhuma** resposta de erro (conflito, recusa, validação) leva conteúdo de recurso que a pessoa não pode ver | `[PILOTO v37]` |
| RN-VIS-02 | **Propostas:** no cliente, só `master` e `financeiro`; na Limeira, só `master` (o piloto expõe a todos da Limeira — [G-01]) | `[PILOTO]` + `[G-01]` |
| RN-VIS-03 | **Projetos (cliente):** `equipe` só vê os atribuídos; `master`, `gerencia` e `financeiro` veem todos da empresa [D-02] | `[PILOTO]` |
| RN-VIS-04 | **Valores** (`contrato.valor`, parcelas em R$): cliente `master`/`financeiro`; Limeira `master`. Para os demais o campo **não existe** na resposta (ausente, não `null`). Com comandos não há "preservar o que o cliente não viu": ele nunca devolve o objeto | `[PILOTO]` + `[G-02]` |
| RN-VIS-05 | **Replanejamento:** o cliente **só** recebe replanejamento com `status='aprovado'` (pendente/recusado são internos da Limeira) | `[PILOTO]` |
| RN-VIS-06 | **Equipe da Limeira para o cliente:** apenas `{id, nome, email, tel, perfil, ativo, foto}` de quem **coordena** projeto dele; **nunca** projetista. Quando a coordenação muda, o novo coordenador chega ao cliente imediatamente (evento em `mudancas`) | `[PILOTO]` |
| RN-VIS-07 | **Projetista:** o nome aparece ao cliente **só nos documentos**; contato nunca | `[PILOTO]` |
| RN-VIS-08 | **Arquivo** segue a visibilidade do documento ao qual está vinculado (proposta, projeto, pedido). Arquivo sem vínculo: só quem enviou (e a Limeira) | `[PILOTO v37]` |
| RN-VIS-09 | **Auditoria** (`/eventos`): só Master da Limeira | `[PILOTO]` |
| RN-VIS-10 | **Estado do cliente** (respostas, downloads, avisos lidos): por pessoa/por lado; nunca cruzam clientes nem lados | `[PILOTO]` |

### 7.2 Cadastros (CAD)

| ID | Regra | Origem |
|---|---|---|
| RN-CAD-01 | **Sem cadastro público.** Acesso por convite de uso único, 72 h. A conta de acesso **só nasce se o cadastro foi aceito** (mesma transação) | `[PILOTO v37]` |
| RN-CAD-02 | **Cliente:** CNPJ **imutável** (aceitar **CNPJ alfanumérico** — vigente desde jul/2026 — com validação de DV); `dominio` não gratuito (lista seed) e **único** entre clientes; razão social consultada à BrasilAPI (hoje no navegador) com digitação manual de *fallback* [D-08] | `[PILOTO]` |
| RN-CAD-03 | **Pessoas do cliente:** e-mail **do domínio do cliente**; só o Master do cliente (ou Master da Limeira) gerencia; Gerente do cliente **autorizado** (`adiciona_pessoas`) só **adiciona**, nunca cria Master nem concede a flag; ninguém remove o **próprio** perfil Master | `[PILOTO]` |
| RN-CAD-04 | **Equipe da Limeira:** funcionários (`master`, `gerencia`, `equipe`) **só** com e-mail `@limeira.eng.br`; `nome` e `email` **imutáveis** depois do cadastro; **projetista e funcionário são cadastros separados** (perfil não migra de um para o outro); nome único; só o Master altera a equipe (Gerente autorizado só **adiciona**, nunca Master nem a flag) | `[PILOTO]` |
| RN-CAD-05 | **Coordenação da Limeira:** só `master` ou `equipe` **ativos**, nunca projetista. Quando o Master **remove o acesso** de um coordenador, a coordenação dos projetos dele passa ao Master (na mesma transação) | `[PILOTO]` (parte no front) |
| RN-CAD-06 | **Coordenação do cliente:** **exatamente um** `coord` por projeto, entre `master`/`equipe` ativos do cliente; `gerencia` é sempre `ver`; `financeiro` não tem papel no projeto. Sem coordenador, o Master é quem deve indicá-lo ("coordenador a indicar") | `[PILOTO]` + `[NOVO]` (unicidade) |
| RN-CAD-07 | **Desativar** pessoa: encerra sessões, mantém histórico. **Reativar** sem senha criada ⇒ novo convite | `[PILOTO]` |
| RN-CAD-08 | **E-mail único global** (não pode existir em dois ambientes) | `[PILOTO]` |
| RN-CAD-09 | Pessoa só edita o **próprio** `avisos`, `foto` e `tel` | `[PILOTO]` |
| RN-CAD-10 | **Registro profissional** (CAU/CREA) vai **junto do nome do autor** em cada documento e no arquivo de autoria da pasta do projeto (snapshot) | `[PILOTO]` |

### 7.3 Pedidos e propostas (PRO)

| ID | Regra | Origem |
|---|---|---|
| RN-PRO-01 | **Pedido** é criado por `master`/`financeiro` do cliente e **não muda** depois de enviado | `[PILOTO]` |
| RN-PRO-02 | A Limeira responde ao pedido em **2 d.u.** com proposta ou **fora do escopo** (mensagem obrigatória; evento `pedido.fora_escopo` e e-mail ao cliente) | `[PILOTO]` + `[FRONT]` (prazo) |
| RN-PRO-03 | **Proposta** só a Limeira (Master) cria. Campos: obra, local, área (m²), emissão, `dias_validade` (default **15**), plano padrão, **preço por m² por plano** (`Lite`/`Full`/`Ultra`), conteúdo (modelo da Limeira ou HTML próprio). **Plano sugerido:** `Lite` se as disciplinas do pedido ⊆ {Arquitetura, Estrutura e fundações}; senão `Full`. Proposta **sem pedido** passa a ser permitida `[NOVO]` | `[PILOTO]`/`[FRONT]` |
| RN-PRO-04 | `expirada` é **derivado**: `aberta` ∧ hoje > emissão + `dias_validade` (dias **corridos**) | `[FRONT]` |
| RN-PRO-05 | **Aprovação:** só o **Master** do cliente, com plano ∈ {Lite, Full, Ultra} e **só** se não houver bloqueio FIN-04. **Pedir ajustes:** exige motivo; ⇒ `revisao`, `nova_versao_prazo` = hoje + **2 d.u.** | `[PILOTO]` + `[FRONT]` |
| RN-PRO-06 | **Revisão da proposta (R01, R02…):** a Limeira emite nova versão; histórico (`proposta_revisoes`) guarda `mudancas` e o `ajuste_atendido`; volta a `aberta` com nova emissão. Só a Limeira (Master) | `[PILOTO]` |
| RN-PRO-07 | **Renovar validade:** só se **expirada**; mesmos valores e escopo; nova emissão = hoje; `dias_validade` ∈ {7, 15, 30}; mensagem opcional; anterior registrada em `proposta_renovacoes` | `[FRONT]` |
| RN-PRO-08 | **Não importunar:** a Limeira liga/desliga; enquanto ligado, **nenhum alerta** (cliente e equipe) sobre a proposta; só vale em `aberta`/`revisao`; registra `{em, por}` | `[PILOTO]` |
| RN-PRO-09 | **Proposta aprovada é congelada**, **inclusive para a Limeira**: não mudam campos comerciais (`obra`, `local`, `area`, `emissao`, `dias_validade`, `plano_padrao`, `preco_m2`, `conteudo`, revisões…), `status`, `plano`, `aprovada_em`, `aprovada_por`. Para outra condição, o cliente pede **nova proposta**. A contratação segue (contrato, cobrança, projeto, cancelamento, não importunar) | `[PILOTO v32]` |
| RN-PRO-10 | **Valor = `area_m2 × preco_m2[plano]`**, calculado **pelo servidor** na aprovação, em centavos. O cliente nunca envia valor | `[FRONT]` → `[G-03]` |
| RN-PRO-11 | **Ids sequenciais por ano** (`PED-2026-008`, `PROP-2026-032`) gerados **pelo servidor**, atômicos, sem colisão entre clientes | `[PILOTO]` (renomeia) → `[NOVO]` (servidor gera) |
| RN-PRO-12 | **Proposta HTML própria** abre por rota isolada (`GET /api/propostas/{id}/html`) com CSP `sandbox`, sem cookies nem acesso à API; registra evento `proposta.vista` | `[PILOTO v32]` |

### 7.4 Contratação (CTR)

| ID | Regra | Origem |
|---|---|---|
| RN-CTR-01 | Etapa da contratação é **derivada** do estado (`contrato → assinatura → pagamento → inicio`) e **só avança** por comando válido (6.2) | `[FRONT]` |
| RN-CTR-02 | **Contrato é feito fora da plataforma** e enviado em **PDF** (só `application/pdf`, validar assinatura de arquivo) pela Limeira (Master) em ≤ **1 d.u.** após a aprovação. O PDF fica **vinculado à proposta**, o cliente baixa e ele entra em `03 Documentos` da pasta do projeto | `[PILOTO]` |
| RN-CTR-03 | **Signatários do cliente:** Masters ativos escolhidos pela Limeira. O lado Limeira já consta assinado no envio. Prazo de assinatura = envio + **3 d.u.** | `[FRONT]` |
| RN-CTR-04 | **Prazo de assinatura vencido:** ninguém do cliente assina; a Limeira **reenvia com prazo novo** (3 d.u.) ou cancela | `[PILOTO v32]` |
| RN-CTR-05 | **Pedido de alteração:** só o Master do cliente, **durante a assinatura**, sem alteração já pendente; **suspende** a assinatura. A Limeira escolhe: **(a) reenviar** contrato corrigido — PDF novo, assinaturas do zero, prazo novo de 3 d.u., versão anterior em `contrato_versoes` com `motivo`; **(b) responder sem alterar** — contrato igual, prazo novo de 3 d.u., resposta em `contrato_respostas`. O cliente **não troca o PDF** nem assina com alteração pedida | `[PILOTO]` |
| RN-CTR-06 | **Signatário que deixou de ser Master/ativo:** a Limeira reenvia ao Master atual (vez da Limeira) | `[FRONT]` |
| RN-CTR-07 | **Todas as assinaturas feitas** ⇒ `assinado_em`; sistema emite a **cobrança da 1ª parcela** (percentual × valor) com vencimento = hoje + **3 d.u.** e envia aviso | `[FRONT]` |
| RN-CTR-08 | **1ª parcela paga** (RN-FIN-03) ⇒ `inicio_prazo` = pagamento + **2 d.u.** para a Limeira iniciar o projeto | `[FRONT]` |
| RN-CTR-09 | **Cancelar contratação:** Master da Limeira, nas etapas `contrato`/`assinatura`/`pagamento`; **motivo obrigatório**; a proposta vai ao histórico (`contratacao_cancelada`); o cliente é avisado | `[FRONT]` |
| RN-CTR-10 | **Iniciar projeto** (Master da Limeira, só na etapa `inicio`): código numérico **3–6 dígitos, único**, gerado pelo servidor (sugestão = maior + 1, editável); `inicio` (default = próximo d.u.); duração em semanas (default = `conteudo.campos.semanas` ou **26**); coordenação da Limeira (`master`/`equipe`); coordenação do cliente (`master`/`equipe` ativos). Efeitos (**uma transação**): cria projeto com `valor`/`plano`/`area` da proposta; **cronograma** (Anexo 18.2); `responsaveis` de cada disciplina do plano = Master; `documentos.preliminar` com o **briefing pendente** (`LIM-XX-XX-BR-CRD-0001`); `parcelas` (P1 paga); atribui `coord` do cliente; grava `atualizacoes` e `projeto_log`; `proposta.projeto_id`; avisa o cliente | `[FRONT]` |
| RN-CTR-11 | **Modos de integração:** `manual` (**produção no piloto**: assinatura e pagamento acontecem fora — D4Sign e boleto/PIX —; a **Limeira confirma** no portal), `provedor` (webhooks assinados), `simulada` (**só dev/teste**; o servidor DEVE recusar subir em produção com `simulada`) | `[NOVO]` (formaliza a decisão do README) |

### 7.5 Financeiro (FIN)

| ID | Regra | Origem |
|---|---|---|
| RN-FIN-01 | **3 parcelas por contrato:** 40% *assinatura do contrato* · 30% *aprovação do projeto básico* · 30% *aprovação do projeto executivo*. Percentuais **congelados no contrato** (default 40/30/30) | `[PILOTO]` + `[FRONT]` |
| RN-FIN-02 | **Liberação:** P1 = `projetos.inicio`; P2 = `fases.basico.aprovada_em`; P3 = `fases.executivo.aprovada_em`. A Limeira (Master) **registra a cobrança** (≤ 1 d.u. depois da liberação); vencimento = cobrança + **3 d.u.**; ao liberar, aviso à empresa (Master/Financeiro) | `[FRONT]` |
| RN-FIN-03 | **Pagamento:** o cliente (`master`/`financeiro`) envia **comprovante** (arquivo) ⇒ encerra a espera do cliente; a Limeira **confirma** em ≤ **1 d.u.** (⇒ `pago_em`) ou **devolve** ("pagamento não identificado", motivo) ⇒ o cliente reenvia. **Nova cobrança** (se vencida) preserva as anteriores | `[FRONT]` |
| RN-FIN-04 | **Bloqueio por parcela em aberto:** parcela **liberada (`liberada_em ≤ hoje`) e não paga** em projeto **arquivado** ⇒ o cliente **continua pedindo** propostas, mas **não aprova** nenhuma, e a Limeira **não envia nem reenvia contrato** (exceto se a 1ª parcela daquela proposta já foi paga) | `[PILOTO v32]` |
| RN-FIN-05 | **Gate de etapa:** o `executivo` só **começa** com a parcela 2 **paga** (a P3 não libera etapa). Enquanto `liberada ∧ ¬paga`: a Limeira **não publica** pranchas do executivo e o cliente **não comenta**. Ao confirmar o pagamento, `real_ini` do executivo = hoje | `[FRONT]` → `[G-04]` |
| RN-FIN-06 | **Pausa é derivada, nunca manual:** parcela cobrada e vencida sem pagamento ⇒ projeto "pausado — pendência do cliente"; o relógio da Limeira **para** (RN-PRZ-03). O comprovante enviado encerra a pausa **do lado do cliente** | `[FRONT]` |
| RN-FIN-07 | **Visibilidade:** valores só `master`/`financeiro` (cliente) e `master` (Limeira) — RN-VIS-04 | |
| RN-FIN-08 | **Arredondamento:** parcela *i* = `arredonda(valor × pct / 100)` (**aritmética inteira em centavos**); a **última** absorve o resto para somar exatamente o valor do contrato `[NOVO]` | |
| RN-FIN-09 | **Confirmação automática** (modo `provedor`): webhook de pagamento compensado confirma sem comprovante; deve ser **idempotente** e validar assinatura do provedor | `[NOVO]` |

### 7.6 Projeto e cronograma (PRJ)

| ID | Regra | Origem |
|---|---|---|
| RN-PRJ-01 | Projeto **só a Limeira cria**, via RN-CTR-10 | `[PILOTO]` |
| RN-PRJ-02 | **Datas planejadas** (`ini`/`fim` das etapas) só mudam por **replanejamento aprovado**; `real_ini`/`real_fim` são gravados **pelo servidor**: aprovar etapa ⇒ `real_fim` da etapa = hoje e `real_ini` da próxima = hoje (exceto se presa a pagamento — RN-FIN-05); publicar o preliminar faz o mesmo; início do projeto ≤ hoje ⇒ `real_ini` da etapa 1 | `[PILOTO]`+`[FRONT]` → o servidor assume |
| RN-PRJ-03 | **Replanejamento:** só o **coordenador da Limeira do projeto** propõe (motivo + novas datas das etapas **ainda não concluídas**; fim novo não pode estar no passado); **Gerente** aprova/recusa (**sem Gerente ativo, o Master**; **ninguém decide o próprio pedido**), prazo de decisão **1 d.u.**; aprovado altera as datas planejadas e, se muda a **entrega final**, grava `pede_ciencia`. O cliente (**Master** ou **coord do projeto**) registra **só** `ciencia {por, em}`. Um pendente por projeto | `[PILOTO]` |
| RN-PRJ-04 | **Cancelar projeto:** só Master da Limeira; ⇒ `cancelado` + `arquivado`, **sem pendências nem ações**; tudo o que foi publicado continua disponível para download; ninguém comenta/aprova | `[PILOTO]` |
| RN-PRJ-05 | **Registro do projeto (log)** é **só por acréscimo**, em **nome de quem grava** e do lado dele; tipos: `PERMISSAO, PERFIL, ACESSO, VISUALIZACAO, DOWNLOAD, NOTA, DECISAO, PUBLICACAO, ATUALIZACAO, ENVIO, EXPORTACAO, PEDIDO, PAGAMENTO, ARQUIVO, CRONOGRAMA`. **No sistema novo o servidor gera o registro** como efeito do comando; o cliente não escreve log | `[PILOTO v37]` → `[NOVO]` |
| RN-PRJ-06 | **Quem só acompanha** (equipe da Limeira sem coordenação, Gerência da Limeira) grava apenas o que a **consulta** gera (acessos, downloads, aberturas, registro) e, no caso da Gerência, replanejamento | `[PILOTO v37]` |
| RN-PRJ-07 | **Sem projeto cancelado/arquivado:** nenhum comando de escrita funcional (exceto downloads e leitura) | `[PILOTO]` |
| RN-PRJ-08 | **Pendências ("a vez de quem")** são calculadas no servidor: Cliente = aprovações, notas na vez do cliente, arquivos devolvidos, pagamento; Limeira = revisões, pranchas, respostas a notas, publicações, pagamentos, replanejamento, contrato | `[FRONT]` |

### 7.7 Etapas, revisões e aprovações (APR)

| ID | Regra | Origem |
|---|---|---|
| RN-APR-01 | **Ordem:** `preliminar → conceitual → basico → executivo`. A etapa N+1 só fica **disponível** com a N aprovada e sem gate de pagamento. `complementares` fora da sequência | `[FRONT]` |
| RN-APR-02 | **Revisão P nova do modelo** (`conceitual`, `basico`): só o coordenador da Limeira (ou Master); **sempre `para_aprovacao=true`** (v39: não existe "só para comentários"); estado `compartilhada`; `prazo_aprovacao[fase]` = hoje + **5 d.u.**; notas `enviada` marcadas como atendidas passam a `atendida`; encerra o pedido de ajustes anterior (`resp_acao`); **nenhuma revisão é apagada**. Código `P` + próximo número (`P01`, `P02`…) | `[PILOTO v39]` |
| RN-APR-03 | **Revisão em aprovação** = a **última** da fase, `compartilhada`, `para_aprovacao`, fase não aprovada | `[PILOTO]` |
| RN-APR-04 | **Aprovar etapa** (conceitual/básico): só o **coordenador do projeto no cliente** (ativo, projeto não cancelado); exige revisão em aprovação; **nenhuma nota da etapa (não-prancha, de qualquer revisão) com status ≠ `encerrada`** — inclusive `enviada` (essas esperam a nova revisão); sem pedido de ajustes em aberto; sem gate de pagamento; ainda **[FRONT→D-09]**: o cliente conferiu/baixou os itens da etapa. **Aprovação é irreversível**. Efeitos: grava `aprovada_em/por`, `real_fim`, libera parcela (básico→P2, executivo→P3), aviso à empresa, log | `[PILOTO v38]` |
| RN-APR-05 | **Solicitar ajustes** (reprovar): coordenador do cliente; grava `resp_acao='recusar'` + `obs`; é o **gatilho da nova revisão**; o relógio do cliente **para**; **não há "aprovada com ajustes"** (removida na v38). Com pedido de ajustes aberto, o cliente **não aprova** até a nova revisão | `[PILOTO v38]` |
| RN-APR-06 | **Publicar C** (após aprovação, ≤ **2 d.u.**): C(n) é **o mesmo arquivo** da P aprovada: `origem_cod` = P aprovada e **mesmos nomes de IFC**; sem novo envio. C é imutável e não recebe notas. No **básico**, a planilha de quantitativos sai junto com a C | `[PILOTO v32]` |
| RN-APR-07 | **Executivo:** conjuntos de pranchas por disciplina do plano (`Lite`: ARQ, EST; `Full`/`Ultra`: ARQ, EST, HID, ELE). Cada envio = nova revisão P em **S3** ("para análise"; **não** S4). O cliente aprova o **executivo inteiro** quando **todas** as disciplinas têm conjunto, **sem comentário `aberta`/`respondida` em prancha**. Após aprovado, a Limeira publica **A2** (≤ 2 d.u.): `estado='A2'`, **mesmas folhas** (mesmos `cod`) da revisão aprovada, com `declaracao {por, em, origem}` de que **só o carimbo mudou**; A2 antes da aprovação é recusado | `[PILOTO v32]` |
| RN-APR-08 | **Estudo preliminar** (não passa por aprovação do cliente): a Limeira só o **publica** com (a) todos os arquivos do cliente (`REQ-…`) **aprovados** — nem `pendente`, nem `devolvido`; (b) todos os documentos da Limeira (`LIM-…`/sem `cod`) **enviados** (sem `pendente`). Publicar ⇒ `fases.preliminar.aprovada_em`, encerra a etapa 1, abre a 2. O cliente **não** aprova o preliminar | `[PILOTO v32]` |
| RN-APR-09 | **Arquivos do cliente** (`REQ-…`): enviados pelo coordenador do cliente (novos ou nova versão pedida); a Limeira confere em **2 d.u.** (`aprov_limeira`: `aprovado`/`devolvido` com motivo); devolvido ⇒ vez do cliente | `[FRONT]` |
| RN-APR-10 | Toda aprovação/ajuste **gera** registro no log, aviso à empresa (perfis Master/Financeiro quando liberar parcela) e evento `projeto.decisao` | `[PILOTO]` |

### 7.8 Notas (NOT)

| ID | Regra | Origem |
|---|---|---|
| RN-NOT-01 | **Tipos:** `comentario`, `duvida`, `problema` (mapeiam BCF `Comment`/`Request`/`Issue`) | `[FRONT]` |
| RN-NOT-02 | **Só os coordenadores** criam nota: coord do projeto no cliente; coord da Limeira (ou Master) na Limeira. Autor = **quem grava** (nunca outro). Status inicial: cliente ⇒ `aberta` (`da_limeira=false`); Limeira ⇒ `aberta` ou `respondida` (`da_limeira=true`) | `[PILOTO v37]` |
| RN-NOT-03 | **Onde cabem notas:** em revisão do modelo `compartilhada` (nunca `publicada`) de etapa **não aprovada**, ou em **prancha** do executivo não aprovado. Etapa aprovada ⇒ notas só para consulta | `[PILOTO v37]` |
| RN-NOT-04 | **Imutabilidade:** ninguém apaga nota; o **conteúdo** (título, obs, tipo, vista, ver, autor) **não muda** depois de criada; só mudam `status`, respostas e campos de ciclo; a **foto** não muda depois de gravada. Respostas são **só por acréscimo**, em nome de quem grava, com `cliente` = lado do autor | `[PILOTO v37]` |
| RN-NOT-05 | **Transições** conforme 6.4; cada lado só faz as transições dele | `[PILOTO v37]`+`[G-06]` |
| RN-NOT-06 | **Cada lado encerra as próprias notas:** o coordenador do cliente, as do cliente; a Limeira, as da Limeira | `[PILOTO]` |
| RN-NOT-07 | **Prazos de resposta:** Limeira responde nota do cliente em **2 d.u.** (etapas com modelo) / **5 d.u.** (executivo); o cliente responde pergunta da Limeira nos mesmos prazos | `[FRONT]` (`PRAZO_RESP`) |
| RN-NOT-08 | **Lista de ações por nota** (`podeAgir`, `responder`, `atender`, `encerrar`, `comparar`, `suaVez`) é **calculada no servidor** e devolvida com a nota; o leitor IFC apenas a exibe (hoje `acoesNota` no front) | `[FRONT]` → `[NOVO]` |
| RN-NOT-09 | **Conteúdo técnico da nota** (json `vista`): câmera `vp` (`pos`,`alvo`,`up`,`fov`), `guids[]` IFC, `camadas`, `corte {n,c}` (n·x + c ≥ 0 visível), âncora de PDF `{pag,x,y,w,h}` (0–1), `prancha`/`pranchaT` | `[PILOTO]`+`leitor-ifc` |
| RN-NOT-10 | **Imagens da nota/revisão** chegam em *data URL* (PNG/JPEG/WebP) ≤ **8 MB** e são **convertidas em arquivo** pelo servidor; a nota guarda só o link `/api/arquivos/{id}?ver=1` | `[PILOTO v37]` |
| RN-NOT-11 | **BCF:** importar (coordenador do projeto, lado correspondente) cria notas com `origem {autor, data, arquivo}`; exportar gera `.bcfzip` BCF 2.1; ambos respeitam RN-NOT-02/03 | `[FRONT]` → Fase 7 |

### 7.9 Documentos e arquivos (DOC)

| ID | Regra | Origem |
|---|---|---|
| RN-DOC-01 | **Upload:** autenticado; **streaming** (nunca carrega o arquivo inteiro na memória); limite `MAX_UPLOAD_MB` (default **500**); grava **SHA-256** e tamanho; nome sanitizado (sem caminho); **allowlist** de extensões/MIME + verificação de **assinatura (magic bytes)**; arquivo parcial é removido em caso de erro | `[PILOTO]` + `[NOVO]` |
| RN-DOC-02 | **Quem envia no projeto:** lado Limeira — coordenador do projeto (ou Master); lado cliente — **coordenador do projeto** (arquivos pedidos, terreno) e **Master/Financeiro** (comprovantes). Projeto cancelado/arquivado: ninguém | `[PILOTO]` (+restringe a Limeira [G-08]) |
| RN-DOC-03 | **Download vs visualização:** `?ver=1` abre inline e **não conta** (leitor IFC, PDF); download normal registra `arquivo.baixado`. O **"baixado" do projeto** só é gravado **depois de o arquivo chegar inteiro ao navegador** (comando de confirmação do cliente, com tamanho/SHA-256 conferidos) | `[PILOTO v32]` |
| RN-DOC-04 | **Conteúdo ativo** (`.html/.htm/.xhtml/.svg/.xml`) **nunca** roda na origem do portal: `Content-Security-Policy: sandbox …` + `X-Content-Type-Options: nosniff`; **recomendado** servir de **origem separada** [D-10] | `[PILOTO v32]` |
| RN-DOC-05 | **Nome padrão das pranchas:** `PROJETO-LIM-VV-NN-DR-SIGLA-NNNN_REV.pdf`; regex `^(?P<pid>[^-]+)-LIM-[A-Z0-9]{2}-[A-Z0-9]{2}-DR-(?P<sg>[A-Z]{3})-\d{4}_(?P<rev>[A-Z]\d{2})\.pdf$`. O conjunto de uma revisão sai em **zip** por `GET …/conjunto?disc=EST&rev=P02`, só com as folhas **mais recentes** daquela disciplina/revisão. Código de documento (26 caracteres, imutável): `PROJETO-ORIGINADOR-VOLUME-NÍVEL-TIPO-DISCIPLINA-NÚMERO` | `[PILOTO v32]` |
| RN-DOC-06 | **Pasta completa** (`GET …/pasta`): zip com `01 Modelos` (`.ifc`), `02 Pranchas` (nome contém `-dr-` ou `.dwg/.dxf`), `03 Documentos` (contrato, preliminar, complementares, anexos), `04 Registro` (`<proj>_registro-do-projeto.txt`, `<proj>_autoria-dos-documentos.txt`), `LEIA-ME.txt` e **`MANIFESTO.txt`** (SHA-256 + bytes de cada arquivo). Textos em **UTF-8 com BOM e CRLF**. Nome repetido: as duas versões vão, a mais nova com data. Gera evento `projeto.pasta` | `[PILOTO v32]` |
| RN-DOC-07 | **Complementares** por categoria: *Gestão da informação, Memórias de cálculo, Memoriais descritivos, Listas de materiais e quantitativos, Especificações técnicas, Responsabilidade técnica (ART/RRT), Relatórios, Manual de uso, operação e manutenção* | `[FRONT]` |
| RN-DOC-08 | **Autoria:** cada documento/conjunto tem `resp` + registro profissional (snapshot); o arquivo `autoria-dos-documentos.txt` lista conjunto de pranchas e documentos (exceto pendentes) | `[PILOTO]` |
| RN-DOC-09 | **Envio e vínculo são uma operação atômica** (sobe como `pendente`; o comando de domínio o vincula na mesma transação). `pendente` > 24 h é coletado | `[G-07]` |
| RN-DOC-10 | **Integridade:** nunca sobrescrever arquivo; mesma `(projeto, nome)` cria **nova versão**; SHA-256 verificado em leitura sob suspeita e em auditoria de backup | `[NOVO]` |

### 7.10 Conclusão e arquivamento (ARQ)

| ID | Regra | Origem |
|---|---|---|
| RN-ARQ-01 | **Entrega final completa** = executivo aprovado ∧ **todos** os arquivos finais prontos: conjunto **A2** de **cada** disciplina do plano + **todos** os complementares sem `pendente`. A **data** (`entrega_completa_em`) = a do **último arquivo publicado**, **gravada pelo servidor** assim que fica completa (hoje o front a grava — [G-04]) | `[PILOTO v32]` + `[FRONT]` |
| RN-ARQ-02 | **Arquivar:** (a) o cliente baixou **todos** os arquivos finais ⇒ `arquivado {motivo:'downloads'}`; (b) **60 dias corridos** após `entrega_completa_em` ⇒ rotina arquiva (`motivo:'prazo'`, `por:'sistema'`), registra no log e envia **lembrete por e-mail** ao Master e ao coordenador do cliente; (c) cancelamento. **Sem entrega completa o prazo não corre.** O cliente só arquiva após executivo aprovado | `[PILOTO v32]` |
| RN-ARQ-03 | **Arquivado:** nada novo sobe; **tudo continua disponível** para download; não volta a ativo | `[PILOTO]` |
| RN-ARQ-04 | Constante `DIAS_ARQUIVO = 60` em **um único lugar** (o piloto a duplica em `regras.py` e `rotinas.py`) | `[G-10]` |

### 7.11 Prazos e relógio (PRZ)

| ID | Regra | Origem |
|---|---|---|
| RN-PRZ-01 | **Dia útil** = segunda a sexta. Cálculo `dias_uteis(data, n)` e `uteis_entre(a, b)` em **um módulo único**, testado, com **feriados nacionais** opcionais [D-03]. Datas "de hoje" sempre em `America/Sao_Paulo` (ADR-07) | `[PILOTO]`+`[FRONT]` |
| RN-PRZ-02 | **Prazo de aprovação do cliente** = `prazo_aprovacao[fase]` (compartilhamento + 5 d.u.) **+** os **dias úteis em que o cliente esperou a Limeira** (notas na vez da Limeira, do recado do cliente até a resposta; pausa por pendência da Limeira). Intervalos são **recortados** ao período da revisão e **mesclados** antes de contar. Algoritmo no Anexo 18.3 | `[PILOTO v37]` (`rotinas.py`) + `[FRONT]` |
| RN-PRZ-03 | **Cronograma** (planejado × realizado × previsão): etapa concluída ⇒ atraso = `real_fim − fim`; em andamento ⇒ previsão = `real_ini + duração + espera da Limeira`, nunca antes de hoje; futuras ⇒ deslocadas pelo atraso da anterior; etapa **presa a pagamento** começa no mínimo hoje. **A espera do cliente (aprovação vencida, pausa, pagamento) é contada à parte** (`atraso_cli`) e **não** é atraso da Limeira. Algoritmo no Anexo 18.3 | `[FRONT]` |
| RN-PRZ-04 | **Relógio parado:** enquanto a aprovação está travada por algo da **Limeira** (nota `aberta`/`enviada`, pedido de ajustes) o prazo do cliente **não corre** e **não há lembrete** | `[PILOTO v37]` |
| RN-PRZ-05 | **Lembretes de aprovação:** ao coordenador do cliente, **2 d.u. antes** do prazo, **no dia**, e **a cada 3 d.u.** depois de vencido (só em dia útil); deduplicados por `chave = fase\|rev\|marco` | `[PILOTO v37]` |
| RN-PRZ-06 | **Quadro de prazos** (todas as constantes) no Anexo 18.1 — deve viver em **um único arquivo de configuração**, não espalhado | `[G-11]` |

---
## 8. Contrato de API

### 8.1 Relação com o piloto e com o front atual (sem camada de compatibilidade)

**Decisão (ADR-05):** o sistema novo **não implementa** as rotas do piloto. Ele expõe **apenas `/api/v1`**. O front v39 continua falando com o **piloto** até existir o front novo; então ocorre o *cutover* único (§16.3).

Mapa **informativo** para quem for construir o front novo (rota do piloto → equivalente em `/api/v1`, §8.3):

| Piloto | Sistema novo |
|---|---|
| `GET /` (HTML com `window.__CDE__` embutido) | **Não existe.** O front novo é entregue como estáticos e consome a API; como servi-los é decisão do projeto do front |
| `GET /entrar` · `/esqueci` · `/convite?t=` | Telas do front novo; API `POST /auth/entrar`, `/auth/esqueci`, `/auth/senha` |
| `POST /api/entrar` · `/api/sair` · `/api/senha` · `/api/esqueci` | `POST /auth/entrar` · `/auth/sair` · `/auth/senha` · `/auth/esqueci` |
| `GET /api/estado` | `GET /auth/eu` + listagens por recurso (`/clientes`, `/projetos`, `/propostas`…), **já projetadas por papel** |
| `GET /api/mudancas?desde=` | `GET /mudancas?cursor=` |
| `POST /api/sincroniza` | **Extinto.** Substituído pelos **comandos de domínio** (§8.3); a mescla de três vias **não** é portada |
| `POST /api/arquivos` · `GET /api/arquivos…` · vínculo | `POST /arquivos` · `GET /arquivos/{id}` (§8.3) |
| `GET /api/projetos/{id}/pasta` · `/conjunto` · `GET /api/propostas/{id}/html` | `GET /projetos/{id}/pasta` · `/conjunto` · `GET /propostas/{id}/html` |
| `POST /api/convites/{id}` | `POST /usuarios/{id}/convite` |
| `GET /api/eventos` | `GET /eventos` |
| `GET /leitor/…` · `GET /saude` | Mantidos (`/saude/profunda` adicionada) |

**Regras**

1. **Nenhuma rota legada** (`/api/estado`, `/api/mudancas`, `/api/sincroniza`) é implementada, e **não existe** o diretório `legado/` no código novo.
2. **O piloto não recebe funcionalidades** até o *cutover*; só correções críticas, cada uma registrada em `docs/DIVERGENCIAS.md` para entrar também no sistema novo.
3. Tudo que for criado ou alterado no piloto até o *cutover* é levado pela **migração única** (§5.4, §16.3). Não há sincronização contínua entre os dois sistemas.
4. **O contrato é o OpenAPI de `/api/v1`**: publicar `docs/openapi.json` desde a Fase 0 e atualizá-lo a cada fase, para que o front possa ser construído em paralelo.
5. Mudança incompatível ⇒ `/api/v2`; nunca alterar o significado de um campo de `/api/v1`.
6. `X-CDE: 1` em toda escrita e cookie `cde_sessao` continuam (§8.2).
7. **Ordem de construção** (do README do piloto, confirmada): **(1)** cadastros → **(2)** pedidos/propostas/contratação → **(3)** projetos/etapas/notas/aprovações → **(4)** arquivos/pastas → **(5)** financeiro. Ver seção 16. Agora é só **ordem de construção**; nada coexiste em produção antes do *cutover*.

### 8.2 Convenções da API definitiva (`/api/v1`)

| Item | Regra |
|---|---|
| **Estilo** | REST com **sub-recursos e verbos de domínio** (`POST /propostas/{id}/aprovar`). Sem `PUT` de documento inteiro para entidades com regra |
| **Autenticação** | Cookie `cde_sessao` (`HttpOnly`, `Secure`, `SameSite=Lax`). Toda escrita exige `X-CDE: 1` **e** `Origin`/`Referer` do próprio host `[SEG-04]` |
| **Formato** | JSON UTF-8; datas `YYYY-MM-DD`; instantes ISO-8601 UTC; dinheiro em **centavos** (inteiro); ids de negócio como string |
| **Erros** | `{"erro": {"codigo": "<slug>", "regra": "RN-APR-04", "mensagem": "<pt-BR>", "detalhes": {…}}}`. Status: `400/422` formato, `401` sem sessão, `403` sem permissão (só se o recurso **é** visível), `404` não existe **ou** sem acesso (**mesma resposta**), `409` regra de negócio/estado/versão, `410` link expirado, `413` tamanho, `429` limite |
| **Concorrência** | Comandos que dependem de estado checam as pré-condições **dentro da transação** com **bloqueio pessimista de linha** no agregado. Edição de cadastros usa `versao` (`If-Match`); divergência ⇒ `409` com o estado atual (já filtrado por permissão) |
| **Idempotência** | Criações (`POST /pedidos`, `/propostas`, uploads, comandos que geram id) aceitam `Idempotency-Key`; repetição devolve o mesmo resultado |
| **Resposta de comando** | Devolve o **recurso atualizado, projetado para o papel de quem chamou**, mais `cursor` (de `mudancas`) |
| **Paginação** | Listas: `?limite=&cursor=`; máximo 200 |
| **Rate limit** | Login e "esqueci": por IP **e** por e-mail; uploads por usuário; ver SEG-06 |
| **OpenAPI** | Gerado e **versionado** (`docs/openapi.json` no CI). `/docs` **desligado em produção** (como no piloto) ou protegido por Master |
| **Idioma das mensagens** | pt-BR; nunca expor stack trace, SQL, caminho de disco ou dado de outro cliente |
| **Correlação** | Header `X-Request-Id` aceito/gerado; vai em logs e em `eventos.request_id` |

### 8.3 Catálogo de endpoints

Legenda de **Quem**: `L-M` Master Limeira · `L-G` Gerência Limeira · `L-C` coord Limeira do projeto · `C-M` Master cliente · `C-F` Financeiro · `C-C` coord cliente do projeto · `*` qualquer autenticado com acesso ao recurso. Todos os comandos geram **evento** (seção 9) e **registro no log do projeto** quando aplicável.

#### Acesso
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `POST /auth/entrar` · `POST /auth/sair` | público/`*` | RF-ACE-01/03; resposta idêntica para e-mail inexistente e senha errada |
| `GET /auth/eu` | `*` | Pessoa logada: perfil, ambiente, papéis por projeto, flags |
| `POST /auth/senha` | convite | Define senha (`token`, `senha`); invalida sessões; cria sessão |
| `POST /auth/esqueci` | público | Sempre `200`; gera convite se o e-mail existe; **tempo de resposta constante** |
| `POST /usuarios/{id}/convite` | `L-M` / `C-M` (mesmo lado/cliente) | Reenvia convite (RF-ACE-04) |

#### Cadastros
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `GET/POST /clientes` · `PATCH /clientes/{id}` | `L-M` | RN-CAD-02 (CNPJ imutável; domínio único e não gratuito) |
| `GET/POST /equipe` · `PATCH /equipe/{id}` | `L-M`; POST também `L-G` autorizado | RN-CAD-04; cria conta + convite na **mesma transação** |
| `GET/POST /projetistas` · `PATCH /projetistas/{id}` | `L-M` | Sem conta |
| `GET/POST /clientes/{id}/pessoas` · `PATCH /pessoas/{id}` | `L-M`, `C-M`; POST também Gerente cliente autorizado | RN-CAD-03 |
| `PUT /projetos/{id}/coordenacao-cliente` | `C-M`, `L-M` | RN-CAD-06 (troca atômica do `coord`) |
| `PUT /projetos/{id}/coordenacao-limeira` | `L-M` | RN-CAD-05 |
| `PUT /projetos/{id}/responsaveis/{disciplina}` | `L-M`, `L-C` | Autor por disciplina (usuário ou projetista) |
| `PATCH /eu/preferencias` | `*` | RN-CAD-09 (`avisos`, `foto`, `tel`) |

#### Pedidos e propostas
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `POST /pedidos` · `GET /pedidos[/{id}]` | `C-M`,`C-F` / `L-M` | RN-PRO-01; id sequencial do servidor |
| `POST /pedidos/{id}/fora-escopo` | `L-M` | RN-PRO-02; mensagem obrigatória; e-mail ao cliente |
| `POST /propostas` | `L-M` | RN-PRO-03; `pedido_id` opcional; HTML próprio via `POST /propostas/{id}/arquivo` |
| `GET /propostas[/{id}]` | `L-M`, `C-M`, `C-F` | RN-VIS-02/04; `status_efetivo` (inclui `expirada`) |
| `POST /propostas/{id}/aprovar` `{plano, obs?}` | `C-M` | RN-PRO-05/10, FIN-04; congela; abre contratação |
| `POST /propostas/{id}/pedir-ajustes` `{motivo}` | `C-M` | RN-PRO-05 |
| `POST /propostas/{id}/revisoes` | `L-M` | RN-PRO-06 |
| `POST /propostas/{id}/renovar` `{dias, msg?}` | `L-M` | RN-PRO-07 |
| `PUT /propostas/{id}/nao-importunar` `{ativo}` | `L-M` | RN-PRO-08 |
| `GET /propostas/{id}/html` | `L-M`, `C-M`, `C-F` | RN-PRO-12 (CSP `sandbox`) |

#### Contratação e financeiro
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `POST /propostas/{id}/contrato` (multipart PDF + signatários) | `L-M` | RN-CTR-02/03; bloqueio FIN-04 |
| `POST /propostas/{id}/contrato/reenviar` | `L-M` | RN-CTR-04/05a/06; guarda versão anterior |
| `POST /propostas/{id}/contrato/responder` `{texto}` | `L-M` | RN-CTR-05b |
| `POST /propostas/{id}/contrato/pedir-alteracao` `{texto}` | `C-M` | RN-CTR-05; suspende assinatura |
| `POST /propostas/{id}/contrato/assinaturas/{signatario}/confirmar` | `L-M` (modo `manual`) / webhook (modo `provedor`) / `C-M` (modo `simulada`, só dev) | RN-CTR-07; ao completar: emite cobrança P1 |
| `POST /propostas/{id}/contratacao/cancelar` `{motivo}` | `L-M` | RN-CTR-09 |
| `POST /propostas/{id}/iniciar-projeto` | `L-M` | RN-CTR-10 (uma transação) |
| `GET /projetos/{id}/parcelas` | `L-M`, `C-M`, `C-F` | RN-VIS-04; situação de cada parcela e pausa |
| `POST /projetos/{id}/parcelas/{n}/cobranca` | `L-M` | RN-FIN-02 |
| `POST /projetos/{id}/parcelas/{n}/comprovante` (multipart) | `C-M`, `C-F` | RN-FIN-03 |
| `POST /projetos/{id}/parcelas/{n}/confirmar` · `…/devolver` `{motivo}` | `L-M` | RN-FIN-03/05; confirmar libera etapa e `real_ini` |
| `POST /webhooks/pagamento` · `/webhooks/assinatura` | provedor (HMAC) | Idempotentes; só no modo `provedor` (Fase 6) |

#### Projeto, cronograma, etapas e aprovações
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `GET /projetos` · `GET /projetos/{id}` | conforme RN-VIS-03 | Projeção por papel (sem `valor`, sem `replan` pendente) |
| `GET /projetos/{id}/pendencias` | `*` | RN-PRJ-08 (vez do cliente / entregas da Limeira, com prazos) |
| `GET /projetos/{id}/cronograma` | `*` | RN-PRZ-03 (linhas, atraso, `atraso_cli`, previsão) |
| `POST /projetos/{id}/replanejamentos` | `L-C`, `L-M` | RN-PRJ-03 |
| `POST /replanejamentos/{id}/decidir` `{decisao, resposta?}` | `L-G` (ou `L-M` sem Gerente) | RN-PRJ-03 |
| `POST /replanejamentos/{id}/ciencia` | `C-M`, `C-C` | RN-PRJ-03 |
| `POST /projetos/{id}/cancelar` `{motivo}` | `L-M` | RN-PRJ-04 |
| `POST /projetos/{id}/modelos/{fase}/revisoes` | `L-C`, `L-M` | RN-APR-02 (IFC por disciplina, itens, nota marcadas atendidas) |
| `POST /projetos/{id}/modelos/{fase}/publicar-c` | `L-C`, `L-M` | RN-APR-06 |
| `POST /projetos/{id}/fases/preliminar/publicar` | `L-C`, `L-M` | RN-APR-08 |
| `POST /projetos/{id}/fases/{fase}/aprovar` `{obs?}` | `C-C` | RN-APR-04 |
| `POST /projetos/{id}/fases/{fase}/solicitar-ajustes` `{obs}` | `C-C` | RN-APR-05 |
| `POST /projetos/{id}/executivo/conjuntos` (disciplina, rev, folhas) | `L-C`, `L-M` | RN-APR-07 |
| `POST /projetos/{id}/executivo/conjuntos/{disc}/publicar-a2` | `L-C`, `L-M` | RN-APR-07 (declaração obrigatória) |
| `POST /projetos/{id}/documentos` · `…/{doc}/conferir` `{aprovado, motivo?}` | `C-C` / `L-C` | RN-APR-08/09 |
| `POST /projetos/{id}/downloads` `{chave}` | `*` | RN-DOC-03 (confirma recebimento; pode disparar arquivamento) |
| `POST /projetos/{id}/consultas` `{tipo, chave}` | `*` | acessos/aberturas |

#### Notas
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `GET /projetos/{id}/notas` | `*` | Cada nota com `acoes {podeAgir, responder, atender, encerrar, comparar, suaVez}` e `prazo` (RN-NOT-08) |
| `POST /projetos/{id}/notas` | `L-C`, `C-C` | RN-NOT-02/03/04/10 |
| `POST /notas/{id}/respostas` `{texto}` | `L-C`, `C-C` | RN-NOT-04/05 |
| `POST /notas/{id}/atender` | `L-C` | `aberta → enviada` (RN-NOT-05) |
| `POST /notas/{id}/encerrar` | `L-C`, `C-C` | RN-NOT-06 |
| `POST /projetos/{id}/notas/bcf` (import) · `GET …/bcf` (export) | `L-C`, `C-C` | RN-NOT-11 (Fase 7) |

#### Arquivos, pastas e administração
| Método e caminho | Quem | Efeito / regras |
|---|---|---|
| `POST /arquivos` (multipart) | conforme RN-DOC-02 | Sobe como `pendente`; devolve `id`, `sha256` |
| `GET /arquivos/{id}[?ver=1]` | conforme RN-VIS-08 | RN-DOC-03/04; `Range` suportado (IFC grande); `Content-Disposition` correto |
| `GET /projetos/{id}/pasta` · `/conjunto?disc=&rev=` | `*` com acesso | RN-DOC-05/06 (gerar em *streaming*, sem arquivo temporário gigante em RAM) |
| `GET /eventos?tipo=&cliente=&desde=&limite=` | `L-M` | RN-VIS-09 |
| `GET /mudancas?cursor=` | `*` | Feed por cursor, filtrado por visibilidade |
| `GET /saude` · `GET /saude/profunda` | público / `L-M` | Liveness; profunda checa banco, armazenamento, outbox atrasado, espaço em disco |

### 8.4 Pontos de atenção da API

- **Dois níveis de `404`:** quem **não pode ver** recebe o mesmo `404` de quem pede o que **não existe** (RN-VIS-01).
- **Comandos são pequenos e atômicos.** Um clique do usuário = um comando = **uma transação** (mudança de estado + registro + evento + outbox).
- **O cliente nunca envia** `autor`, `quem`, `lado`, datas calculadas, `status` derivado, valores ou ids sequenciais. O servidor os preenche.
- **Uploads grandes:** `POST /arquivos` é *streaming*; **recomendado** upload retomável (protocolo tus ou partes) para IFC > 100 MB [D-11].
- **Sem rotas legadas** (8.1): o contrato é somente `/api/v1`.

---

## 9. Eventos, auditoria e notificações

### 9.1 Princípios

1. **Todo comando bem-sucedido** grava um `evento` **na mesma transação** (e uma linha em `outbox` quando há destino externo). Nada de "gravar e torcer para enviar".
2. **Toda recusa** de regra grava `evento` tipo `recusado` (com a regra violada) — insumo para acompanhar o uso real.
3. `eventos` é **append-only** (SEG-09) e **nunca** guarda segredos, tokens, senhas nem conteúdo de arquivos.
4. Eventos carregam `cliente`, `registro` (entidade), `usuario` e, nos projetos, as **entradas novas do log** (`detalhes.registros`, até 20).

### 9.2 Catálogo de eventos

| Tipo | Quando | Notifica (via n8n, conforme `preferencias_aviso`) |
|---|---|---|
| `login` · `login.falhou` · `senha.criada` · `senha.redefinida` · `senha.pedido` | Acesso | só auditoria |
| `pedido.novo` | Cliente enviou pedido (Limeira tem **2 d.u.**) | Limeira (Master) |
| `pedido.fora_escopo` | Limeira respondeu "fora do escopo" | Cliente (e-mail com o texto) |
| `proposta.nova` · `proposta.revisada` · `proposta.renovada` | Ciclo da proposta | Cliente (Master/Financeiro) |
| `proposta.aprovada` · `proposta.ajustes` | Decisão do cliente | Limeira |
| `proposta.nao_importunar` · `proposta.vista` | Controle / leitura | auditoria |
| `contrato.enviado` · `contrato.reenviado` · `contrato.alteracao_pedida` · `contrato.respondido` · `contrato.assinado` | Contratação | Cliente/Limeira conforme a vez |
| `contratacao.cancelada` | Cancelamento | Cliente |
| `cobranca.emitida` · `pagamento.comprovante` · `pagamento.confirmado` · `pagamento.devolvido` | Financeiro | Cliente (pagadores)/Limeira (Master) |
| `projeto.iniciado` | Projeto criado | Cliente |
| `projeto.publicacao` | Revisão/pranchas compartilhadas | Cliente |
| `projeto.decisao` | Aprovou / pediu ajustes | Limeira |
| `projeto.nota` · `nota.respondida` · `nota.encerrada` | Notas | Quem tem a vez |
| `projeto.replan.proposto` · `.aprovado` · `.recusado` · `.ciencia` | Replanejamento | Gerente / coordenador / cliente (se aprovado) |
| `projeto.arquivo` · `projeto.arquivado` · `projeto.cancelado` | Conclusão | Cliente |
| `projeto.pasta` · `arquivo.enviado` · `arquivo.baixado` | Arquivos | auditoria |
| `lembrete.aprovacao` | Rotina (RN-PRZ-05) | Coordenador do cliente |
| `recusado` | Tentativa barrada (com `regra`) | auditoria / monitoramento |
| `admin` | CLI | auditoria |

### 9.3 Webhook para o n8n

- `POST {N8N_WEBHOOK}` com `{"schema": 1, "eventos": [ … ]}`, cabeçalhos `X-CDE-Segredo` (compatível com o piloto) **e**, recomendado, `X-CDE-Assinatura: sha256=<HMAC do corpo>` com `N8N_SEGREDO` [SEG-10].
- Entrega **pela `outbox`** (não em *thread* solta): *backoff* exponencial, até **20 tentativas**, `entregue_em` ao confirmar; o n8n deduplica por `evento.id`.
- Alarme (OP-05) quando houver evento não entregue há mais de **30 min**.

### 9.4 E-mail direto (SMTP)

- **Só** convite, redefinição de senha e lembretes críticos (aprovação, arquivamento). Avisos do dia a dia saem pelo n8n.
- **Também via outbox**: falha de SMTP **não** pode perder o convite. **NÃO DEVE** registrar o **link/token** em log (o piloto loga o link quando o envio falha — [G-13]).
- Modelos de e-mail em arquivos versionados (texto simples + HTML); remetente `cde@limeira.eng.br`.

### 9.5 "Sininho" (avisos no portal)

O front hoje **deriva** a maioria dos avisos do estado (pendências, prazos). O servidor mantém apenas: **avisos da empresa** (`avisos`: parcela liberada, aprovação feita por outra pessoa; destinatário por **perfil**) e **lidos** (`avisos_lidos`). `GET /projetos/{id}/pendencias` expõe os números para o front parar de recalcular (RN-PRJ-08).

---

## 10. Rotinas agendadas

**Mecanismo (recomendado):** um serviço `worker` no `docker-compose` (mesma imagem, ponto de entrada próprio) com agendador interno e **exclusão mútua entre instâncias** por job (trava consultiva ou equivalente) — substitui o `crontab` do host. Se mantiver cron do host, usar `docker compose exec -T worker …` e **`TZ=America/Sao_Paulo`**. Todo job é **idempotente** e registra início/fim/contagem em `eventos` (`tipo='job'`).

| Job | Quando | O que faz | Regras |
|---|---|---|---|
| `arquivar_vencidos` | diário **06:40** | Arquiva projetos com `entrega_completa_em + 60 d` ≤ hoje (e executivo aprovado, não arquivados); grava log; e-mail de lembrete ao Master e ao coordenador do cliente | RN-ARQ-02 |
| `lembretes_aprovacao` | diário **06:40** (só dia útil) | Lembretes de aprovação (−2 d.u., dia, cada 3 d.u. depois) | RN-PRZ-02/04/05 |
| `reenviar_outbox` | a cada **10 min** | Reenvia eventos/e-mails não confirmados | 9.3/9.4 |
| `limpar_sessoes_convites` | diário | Remove sessões e convites vencidos | RF-ACE |
| `coletar_orfaos` | diário | Remove arquivos `pendente` > 24 h (arquivo físico + linha) | RN-DOC-09 |
| `verificar_integridade` | semanal | Reconfere SHA-256 de uma amostra de arquivos; alerta divergência | RN-DOC-10 |
| `alertar_prazos` *(recomendado)* | diário | Avisos para a **Limeira**: pedido sem resposta, contrato a enviar, cobrança a registrar, projeto a iniciar, publicação C/A2 vencendo | RN-PRO-02, CTR, FIN, APR-06 |
| `expirar_propostas` *(opcional)* | diário | Dispara `proposta.expirada` (o status em si é derivado) | RN-PRO-04 |

> **Atenção (lacuna do piloto, [G-14]):** o piloto percorre `executivo` em `lembra_aprovacoes`, mas **nada grava `prazo_aprovacao.executivo`** (só o conceitual/básico recebem prazo ao compartilhar). Resultado: **nunca há lembrete do executivo**. O sistema novo DEVE definir `prazo_aprovacao.executivo` ao **completar o conjunto** de pranchas (compartilhamento S3 completo) **ou** documentar a decisão de não ter prazo [D-06].

---
## 11. Requisitos não funcionais

> Os números abaixo são **metas propostas** `[NOVO]` (o piloto não tem medição). Devem ser **confirmadas com medição** em homologação; se irreais, ajustar com registro de decisão.

### 11.1 Capacidade assumida (dimensionamento inicial)

| Item | Premissa |
|---|---|
| Usuários | até ~150 contas ativas (Limeira + clientes), ~30 simultâneas |
| Clientes / projetos | até ~50 clientes, ~100 projetos ativos, ~1.000 acumulados em 3 anos |
| Arquivos | IFC de até **500 MB**; ~50–200 GB acumulados no primeiro ano (**medir**; é o que define o armazenamento) |
| Notas | até alguns milhares por projeto grande |
| Infra | **uma VPS compartilhada** com OpenProject, Rocket.Chat e n8n (README) — o CDE **não pode** consumir toda a RAM/CPU |

### 11.2 Requisitos

| ID | Requisito | Meta |
|---|---|---|
| RNF-01 | Latência de leitura/comando (exceto arquivos) | p95 ≤ **400 ms**; carga inicial do portal (`GET /auth/eu` + listagens principais) p95 ≤ **1,2 s** com 100 projetos |
| RNF-02 | Upload/download de arquivos | **Streaming** (memória constante por requisição); IFC 500 MB sobe e baixa sem *timeout* de proxy; suporte a `Range` |
| RNF-03 | Disponibilidade | **99,5%/mês** (VPS única). Janela de manutenção avisada. Alta disponibilidade **fora do escopo** (registrar como risco) |
| RNF-04 | Durabilidade | **RPO ≤ 24 h**, **RTO ≤ 4 h** (confirmar [D-14]); backup **off-site** e restauração **ensaiada** mensalmente |
| RNF-05 | Consistência | Cada comando é **uma transação ACID**; nenhum estado intermediário visível (ex.: arquivo sem vínculo, parcela liberada sem aviso) |
| RNF-06 | Concorrência | Dois comandos simultâneos no mesmo agregado **serializam** (bloqueio de linha); nunca duas aprovações, dois ids iguais, dois pagamentos confirmados |
| RNF-07 | Manutenibilidade | Regras de domínio em **funções puras** (sem I/O); análise estática/tipagem no nível mais estrito da linguagem; verificação automática de que `dominio/` **não importa** framework, acesso a dados nem relógio; cobertura (seção 15) |
| RNF-08 | Observabilidade | Logs JSON com `request_id`; `/saude`; métricas e alertas (seção 14) |
| RNF-09 | Portabilidade | Tudo roda com `docker compose up`; **nenhum** segredo/URL/caminho fixo no código; configuração por variável de ambiente validada na partida |
| RNF-10 | Evolução de esquema | Migrações **expand → migrate → contract**, compatíveis com a versão anterior da aplicação (deploy sem queda) |
| RNF-11 | Estabilidade do contrato | `/api/v1` versionado; mudança incompatível exige `/api/v2` (8.1) |
| RNF-12 | Acessibilidade de integração | OpenAPI gerado; erros estáveis (`codigo`, `regra`) para o front tratar |
| RNF-13 | Tamanho de resposta | `GET /` (portal ~8 MB, 2–3 MB gzip) com `Cache-Control` adequado e **ETag**; separar bibliotecas em estáticos com cache é **desejável** (README, item 7) |
| RNF-14 | Fuso e idioma | `America/Sao_Paulo`; pt-BR; datas `dd/mm/aaaa` só em texto de e-mail/arquivo |

### 11.3 Organização do código (a separação é obrigatória; os nomes são sugestão)

```
src/
  entrada-http  entrada-worker        # duas entradas da mesma base de código
  config/                             # configuração validada (fail-fast) e regras (Anexo 18.1)
  dominio/                            # PURO: sem framework, sem acesso a dados, sem relógio global
    prazos  permissoes  dinheiro  cronograma  relogio
    regras/                           # propostas, contratos, financeiro, projetos, aprovacoes, notas, arquivos, cadastros
  modulos/<dominio>/                  # rotas · casos de uso (= comandos) · esquemas de entrada · repositório · projeção de resposta
  infra/                              # armazenamento · email · n8n · outbox · auditoria
                                      # assinatura/{manual,provedor,simulada} · pagamento/{manual,provedor,simulada}
  jobs/                               # rotinas agendadas
migrations/                           # migrações versionadas
scripts/                              # admin · migra-piloto · backup · restore · deploy
test/                                 # unit/ integracao/ paridade/ e2e/ seguranca/ concorrencia/ migracao/ desempenho/ fixtures/piloto/
docs/                                 # adr/ · SUPOSICOES.md · DIVERGENCIAS.md · openapi.json · runbooks/
```
- **O relógio é injetado** (`Clock`) nas regras e nos serviços: nenhum acesso direto ao relógio do sistema fora de `infra/`. Testes controlam o "hoje".
- **Casos de uso** recebem `(transação, usuário, comando, relógio)` e devolvem um resultado tipado; as rotas são finas (validar, autorizar, chamar o caso de uso, projetar a resposta).
- **Projeto novo, piloto intacto:** o sistema definitivo nasce como projeto **novo**, na tecnologia escolhida ([D-01]). O piloto permanece como oráculo (ADR-13) e **não recebe funcionalidades**.

---

## 12. Segurança e privacidade (LGPD)

### 12.1 Requisitos de segurança

| ID | Requisito | Origem |
|---|---|---|
| **SEG-01** | Senhas com **argon2id** (parâmetros revisados), mínimo 10 caracteres com letras e números; **nunca** em log; verificação em tempo constante | `[PILOTO]` |
| **SEG-02** | Sessão: token aleatório 256 bits; no banco só o **SHA-256**; trocar a sessão no login e ao mudar a senha; **encerrar todas** ao redefinir senha/desativar; expiração absoluta 72 h (+ inatividade opcional) | `[PILOTO]` |
| **SEG-03** | Cookie `HttpOnly`, `Secure`, `SameSite=Lax` (recomendado prefixo `__Host-`); `COOKIE_SEGURO=false` **proibido em produção** (a aplicação recusa subir) | `[PILOTO]` |
| **SEG-04** | **CSRF:** `X-CDE: 1` em toda escrita **e** verificação de `Origin`/`Referer` | `[PILOTO]`+`[NOVO]` |
| **SEG-05** | Cabeçalhos: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: SAMEORIGIN` (o leitor roda em moldura do mesmo site), HSTS (no Traefik), `Permissions-Policy`; **CSP** — o portal atual é um HTML único com *script* embutido (exige `unsafe-inline`); separar em estáticos para CSP estrito é **recomendado** [D-15]. `connect-src https://brasilapi.com.br` se a consulta de CNPJ ficar no navegador | `[PILOTO]` |
| **SEG-06** | **Limites de tentativa:** login por **IP e por e-mail**; bloqueio progressivo (o bloqueio fixo por e-mail do piloto permite **negar acesso** a terceiros — [G-17]); `esqueci` ≤ 5/h por e-mail e por IP; respostas **idênticas** para e-mail existente/inexistente (inclusive tempo) | `[PILOTO]`+`[G-17]` |
| **SEG-07** | **Autorização central** (`dominio/permissoes`), **negar por padrão**, checagem **por objeto** em toda rota (anti-IDOR). Teste automatizado percorre **todas as rotas × todos os perfis × recurso de outro cliente** | `[NOVO]` |
| **SEG-08** | **Validação de entrada** estrita (esquemas/DTOs que **rejeitam campos desconhecidos**). Manter a regra do piloto: ids/códigos/situações/nomes **sem aspas nem sinais de tag** (`"`, `<`, `>`, `` ` ``) e imagens só como *data URL* PNG/JPEG/WebP ou `/api/arquivos/<uuid>` — o front interpola esses campos em HTML | `[PILOTO v37]` |
| **SEG-09** | `eventos`, `projeto_log`, `nota_respostas` etc. **append-only**: o usuário de banco da aplicação **não tem** `UPDATE/DELETE` nessas tabelas | `[NOVO]` |
| **SEG-10** | **Segredos** só em ambiente/`.env` (modo 600, fora do repositório e da imagem); rotação documentada; webhooks de entrada **autenticados por HMAC** e com *timestamp* anti-replay; webhook de saída com `X-CDE-Segredo` + assinatura | `[PILOTO]`+`[NOVO]` |
| **SEG-11** | **Uploads:** allowlist de extensão/MIME, **magic bytes**, tamanho, nome sanitizado, nunca usar nome do cliente como caminho; **ClamAV** nos envios do cliente [D-12]; zip de saída **sem** *zip-slip* e sem caminhos absolutos | `[PILOTO]`+`[NOVO]` |
| **SEG-12** | **Conteúdo ativo isolado** (RN-DOC-04); `Content-Disposition` correto; `nosniff` | `[PILOTO]` |
| **SEG-13** | Armazenamento por **chave opaca (UUID)**; nada de caminho vindo do usuário; checar *path traversal* no leitor estático (`/leitor/…`) como no piloto | `[PILOTO]` |
| **SEG-14** | Contêiner **não-root** (uid 1000), imagem mínima, dependências **fixas** (arquivo de travamento versionado e instalação reprodutível) com varredura de vulnerabilidades de dependências e da imagem no CI | `[PILOTO]`+`[NOVO]` |
| **SEG-15** | **Banco com privilégio mínimo:** papel da aplicação sem DDL; migrações com papel separado; porta do banco **não exposta**; backups **criptografados** | `[NOVO]` |
| **SEG-16** | **MFA (TOTP)** para perfis da Limeira (Master/Gerência) e opcional ao Master do cliente [D-07] | `[NOVO]` |
| **SEG-17** | **Logs sem segredos** (senha, token, link de convite, corpo de upload). IP e *user-agent* só onde há necessidade (sessões, auditoria) | `[G-13]` |
| **SEG-18** | **Proxy confiável:** a aplicação só confia nos cabeçalhos `X-Forwarded-*` vindos do **endereço/rede do Traefik** (configuração `TRUST_PROXY`; o piloto usa `--forwarded-allow-ips='*'`: qualquer contêiner na rede `proxy` forja o IP — [G-15]); o IP real alimenta limite de tentativas e auditoria | `[G-15]` |
| **SEG-19** | **Limite de corpo** por rota (JSON ≤ 2 MB; listas de itens em comando ≤ 200; uploads só em rotas de arquivo) — o piloto não limita ([G-20]) | `[G-20]` |
| **SEG-20** | **Testes de segurança** no CI: IDOR, CSRF, XSS em campos, SQLi (consultas sempre parametrizadas, qualquer que seja a camada de acesso a dados), *upload abuse*, *zip bomb*, enumeração de contas, regressão dos testes `adversarial.py` do piloto | `[PILOTO]`+`[NOVO]` |

### 12.2 LGPD (a validar com jurídico — [D-13])

| Tema | Requisito |
|---|---|
| **Papéis** | Controlador: Limeira Engenharia. Operadores prováveis: provedor da VPS, n8n, SMTP, provedores de assinatura/pagamento. Manter **inventário de dados e de operadores** (`docs/lgpd.md`) |
| **Dados tratados** | Nome, e-mail, telefone, foto, CNPJ/razão social (PJ), IP e *user-agent*, registro profissional (CAU/CREA), conteúdo de projeto e arquivos |
| **Termos e privacidade** | Exibir **Termos de Uso e Política de Privacidade no primeiro acesso**, com **aceite registrado** (`aceites`: usuário, versão, data, IP). Novo texto ⇒ novo aceite |
| **Retenção (defaults a confirmar)** | Sessões 72 h · logs de acesso/auditoria **≥ 6 meses** · dados de projeto **5 anos após o arquivamento** (responsabilidade técnica por obra) · comprovantes e contratos conforme obrigação fiscal/contratual. Política implementada em rotina, não manual |
| **Direitos do titular** | Procedimento documentado para **acesso/exportação**, **correção** e **eliminação/anonimização** (pessoa desativada ≠ apagada; anonimizar nome/e-mail/telefone mantendo o **vínculo de auditoria** quando houver base legal) |
| **Minimização** | Não coletar além do necessário; foto e telefone opcionais; nenhum dado pessoal em URL/*query string* |
| **Incidentes** | Runbook de resposta a incidente (`docs/runbooks/incidente.md`): contenção, avaliação, comunicação à ANPD e aos titulares quando exigido |
| **Transferência** | Registrar onde os dados e backups residem (país/provedor) |

---

## 13. Infraestrutura e implantação

### 13.1 Topologia

```
 Internet ──► Traefik (rede externa "proxy"; TLS Let's Encrypt)  ──►  app  (aplicação)  ──┐
                                                                       worker (jobs)  ─────────┤──► db (SGBD relacional)   [rede "interna"]
                                                                       clamav (opcional)  ─────┘
                                        volumes: banco · arquivos        backup (cron host) ──► /opt/backups/cde ──► cópia off-site
 Outros serviços na mesma VPS: OpenProject · Rocket.Chat · n8n   (compartilham o Traefik e os recursos)
```

| ID | Requisito |
|---|---|
| **INF-01** | Domínio de produção `cde.limeira.eng.br` (DNS `A` no painel da Hostinger). Homologação em `teste.cde.limeira.eng.br`, **banco e volume separados**, com **dados de demonstração** (nunca dados reais de cliente) |
| **INF-02** | `docker compose` com serviços **`app`**, **`worker`**, **`db`** (+ `clamav` opcional). `app` e `worker` usam **a mesma imagem**. Redes: `proxy` (externa, só o `app`) e `interna` (db/worker). **Nenhuma porta do banco publicada** |
| **INF-03** | Rótulos do Traefik (`Host`, `entrypoints`, `tls.certresolver`, porta interna da aplicação) com **nomes de *entrypoint* e *certresolver* lidos do `.env`** (copiar dos usados no compose do OpenProject — comando no README). **Conferir** nos docs da versão do Traefik instalada os *timeouts* de leitura/escrita/ociosidade e o limite de corpo: devem permitir **upload de 500 MB** por conexão lenta e *download* longo |
| **INF-04** | **Limites de recursos** (`mem_limit`, `cpus`) por serviço para não prejudicar OpenProject/Rocket.Chat/n8n; `restart: unless-stopped`; *healthchecks* (`app`: `/saude`; `db`: verificação de prontidão do SGBD) |
| **INF-05** | **Imagem**: base mínima da tecnologia escolhida (fixar versão e *digest*), *multi-stage* (ferramentas de *build* **fora** da imagem final; só o artefato e as dependências de produção), usuário não-root, modo de produção ativado. Raiz do sistema de arquivos **somente leitura**, com área temporária em memória, quando possível |
| **INF-06** | **Instâncias HTTP:** executar **≥ 2 instâncias** do `app` (disponibilidade e uso de todos os núcleos, conforme o modelo de execução da tecnologia); isso **proíbe estado em memória** (§2.3). Jobs **não** rodam nas instâncias HTTP (serviço `worker` separado) |
| **INF-07** | **Volumes nomeados** `banco` e `arquivos`; backup referencia o nome real do volume (`cde_arquivos`, pelo `name: cde` do compose) |
| **INF-08** | **Configuração só por ambiente**, validada na partida (*fail-fast*). Em `ENV=producao` a aplicação **recusa subir** se: `COOKIE_SEGURO=false`, modo de assinatura/pagamento `simulada`, `BANCO_SENHA` vazia/curta, `N8N_WEBHOOK` definido sem `N8N_SEGREDO`, `DOMINIO_LIMEIRA` vazio |
| **INF-09** | **Deploy reproduzível** (`scripts/deploy.sh`): (1) backup do banco; (2) `docker compose pull/build`; (3) aplicar as migrações com o papel de migração; (4) subir `app`/`worker`; (5) *smoke test* (`/saude/profunda`); (6) rollback = imagem anterior (migrações *expand/contract* garantem compatibilidade) |
| **INF-10** | **CI/CD** (GitHub Actions ou equivalente; o diretório atual **não é repositório git** — `git init` é pré-requisito): análise estática/tipagem, testes com **o SGBD real** (serviço), checagem de migrações (aplicar do zero e verificar divergência), varredura de dependências e da imagem, snapshot do OpenAPI. **Merge só com CI verde** |
| **INF-11** | **E-mail:** SMTP Hostinger (`cde@limeira.eng.br`); configurar **SPF, DKIM e DMARC** do domínio para entregabilidade dos convites |
| **INF-12** | **Relógio/fuso:** `TZ=America/Sao_Paulo` nos serviços; NTP no host |
| **INF-13** | **Armazenamento de arquivos** atrás de `ArmazenamentoArquivos`; **monitorar espaço em disco** (alerta ≥ 80%); caminho de migração para S3-compatível documentado |
| **INF-14** | **Assets do leitor** (`/leitor/…`) com `Cache-Control` imutável para JS/CSS com hash e `no-cache` para HTML/`.wasm` (como no piloto). Se habilitar o `web-ifc-mt` (multithread, usa `SharedArrayBuffer`), **verificar** se é necessário isolamento de origem (COOP/COEP) para a versão usada |

Exemplo-alvo de `docker-compose.yml`: Anexo 18.8. Variáveis de ambiente: Anexo 18.5.

---

## 14. Operação: observabilidade, backup e restauração

| ID | Requisito |
|---|---|
| **OP-01** | **Logs estruturados (JSON)** em `stdout`, com `request_id`, `usuario_id`, rota, status, duração. Rotação pelo Docker (`max-size`/`max-file`). Sem PII desnecessária e **sem segredos** (SEG-17) |
| **OP-02** | `GET /saude` (liveness) e `GET /saude/profunda` (banco, armazenamento gravável, espaço livre, atraso da `outbox`, último *job*) |
| **OP-03** | **Métricas** (Prometheus em `/metrics` restrito à rede interna **ou** equivalente): taxa/latência por rota, 4xx/5xx, tentativas de login falhas, tamanho da fila `outbox`, duração dos jobs, uso de disco |
| **OP-04** | **Monitoramento externo** (README sugere Uptime Kuma/n8n): alerta quando `/saude` falha, **quando o backup não rodou** (*heartbeat*), quando um *job* falha, quando o disco passa de 80% |
| **OP-05** | **Alertas de negócio/operação:** `outbox` com evento não entregue > 30 min; pico de `login.falhou`; `recusado` anormal; job sem execução |
| **OP-06** | **Backup diário** (03:45, depois do Rocket.Chat e do OpenProject): *dump* consistente do banco + cópia **incremental** dos arquivos (**recomendado** ferramenta incremental com deduplicação, ex.: restic ou borg, no lugar do `tar.gz` completo diário, que cresce sem limite). Retenção mínima de **14 dias** diários + **semanais/mensais** (a definir) |
| **OP-07** | **Cópia off-site e criptografada** (outro provedor/região). Uma VPS única é ponto único de falha ([G-19]) |
| **OP-08** | **`scripts/restore.sh` e runbook** de restauração (banco + arquivos + conferência de SHA-256 e de contagens). **Ensaio mensal** em ambiente de homologação com registro do tempo gasto; **CI noturno** restaura o último dump em banco descartável e roda *smoke test* |
| **OP-09** | **Runbooks** em `docs/runbooks/`: restauração; rotação de segredos; trocar SMTP; reenviar convites; reprocessar `outbox`; recuperar disco cheio; incidente de segurança/LGPD; aplicar migração com *rollback* |
| **OP-10** | **Retenção operacional:** `eventos` e `outbox` entregues arquivados/particionados por mês após 12 meses (sem violar a retenção legal); limpeza de `sessoes`/convites vencidos |

---
## 15. Estratégia de testes e critérios de aceite

### 15.1 Princípios

1. **Nenhuma regra sem teste.** Cada `RN-*` do §7 tem **ao menos um teste** que traz o identificador da RN **no título** (ex.: título `RN-APR-04 — aprovação exige parcela paga`). Um script simples (`scripts/cobertura-rn`) lê o §7 e falha o CI se houver `RN` sem teste.
2. **Banco real.** Testes de integração rodam **no mesmo SGBD de produção** (contêiner de serviço do CI). **Proibido** substituto embarcado/em memória de outro SGBD: campo JSON, bloqueio de linha, restrições parciais/`EXCLUDE` e gatilhos têm de ser exercitados.
3. **Relógio controlado** (`Clock` injetado). Os testes de prazo/arquivamento **não** dependem do dia em que rodam.
4. **Portar o que já existe.** Todo teste do piloto (`tests/e2e.py`, `adversarial.py`, `leitor.py`, `rotinas.py`, `varredura.py`) deve ter os **cenários reescritos** na stack-alvo (os arquivos do piloto são o roteiro) e continuar passando **ou** ter a divergência registrada em `docs/DIVERGENCIAS.md` com justificativa (§0.4).
5. **Regra de negócio = função pura + teste de tabela** (testes parametrizados). Regras de prazo e cronograma têm testes **de propriedade** (biblioteca de testes de propriedade da tecnologia escolhida): *dias úteis nunca caem em fim de semana*, `uteis_entre` é inversa de `dias_uteis`, mesclagem de intervalos é idempotente.

### 15.2 Camadas

| Camada | O que cobre | Meta |
|---|---|---|
| **Unitário (`dominio/`)** | Regras puras: prazos, dinheiro/parcelas, cronograma, relógio de aprovação, máquinas de estado, `pode()` | **≥ 95%** de linhas e ramos no pacote `dominio/` |
| **Integração (API + banco)** | Cada comando de ponta a ponta: autorização, transação, evento, `outbox`, resposta | Todo endpoint do §8.3 com **caso feliz + cada erro documentado** |
| **Permissões (`T-PERM`)** | Tabela gerada a partir do §4.2: **perfil × ação × recurso (próprio/de outro cliente/de projeto não atribuído)** | **100%** das células da matriz; recurso de outro cliente **sempre** 403/404 |
| **Paridade com o piloto (`T-PAR-*`)** | Sobre `dados-demo.json`, comparar com as *fixtures* do piloto (ADR-13): `T-PAR-VIS` (conjunto de ids visíveis por perfil), `T-PAR-REGRAS` (valor, parcelas, prazos, `entregaCompletaEm`), `T-PAR-CRONO` (cronograma, atraso, previsão, pendências). **Compara regras, não o formato das respostas** | Zero diferença não justificada (divergência intencional vai para `DIVERGENCIAS.md`) |
| **Cenários ponta a ponta (`T-E2E`)** | Ciclo de vida completo **só por HTTP** (pedido → proposta → contrato → parcela paga → projeto → etapas → aprovação → entrega → arquivamento) para os 4 perfis, como o futuro front fará | Todos os cenários verdes; é o substituto do "front real" na aceitação |
| **Migração (`T-MIG`)** | Ver 15.4 | 100% dos casos |
| **Concorrência** | Duas requisições simultâneas (`Promise.all` sobre conexões distintas) nos mesmos agregados | Ver 15.3 |
| **Segurança** | SEG-20 (IDOR, CSRF, XSS em campos, injeção, *upload abuse*, enumeração, *zip bomb*, fixação de sessão) | Zero falha; cada vulnerabilidade encontrada vira teste de regressão |
| **Contrato** | Snapshot do OpenAPI de `/api/v1` | Mudança de contrato **quebra o CI** até aprovação explícita |
| **Rotinas** | Cada job com relógio simulado: idempotência (rodar 2× = mesmo resultado) e *advisory lock* | Todos os jobs do §10 |
| **Desempenho (fumaça)** | Carga inicial do portal com 100 projetos/10 mil notas sintéticos; upload/download de 500 MB com memória estável | Metas do §11 |
| **Restauração** | CI noturno: restaura o último dump em banco limpo e roda *smoke test* (OP-08) | Verde toda noite |

### 15.3 Testes de concorrência obrigatórios

| ID | Cenário | Resultado exigido |
|---|---|---|
| T-CONC-01 | Duas aprovações da mesma etapa ao mesmo tempo | Exatamente **uma** vence; a outra recebe `conflito`; **um** evento |
| T-CONC-02 | Dois "iniciar projeto" com o mesmo código | Um sucesso; o outro viola unicidade (`409`) |
| T-CONC-03 | Duas confirmações do mesmo comprovante | Uma efetiva; **um** pagamento; **um** evento |
| T-CONC-04 | Dois uploads concorrentes da mesma prancha/revisão | Dois ids distintos ou rejeição da duplicada; **nenhum arquivo órfão** |
| T-CONC-05 | Escrita do cliente e da Limeira na mesma nota | Ambas preservadas, em ordem; **vez** coerente |
| T-CONC-06 | Duas instâncias do `worker` ao mesmo tempo | A exclusão mútua entre instâncias impede execução dupla |
| T-CONC-07 | Edição de cadastro com `versao` desatualizada (`If-Match`) | `409` com o estado atual filtrado por permissão; nada é sobrescrito |
| T-CONC-08 | Falha no meio do comando (injetar exceção após gravar o arquivo e antes do *commit*) | **Nada** persiste; arquivo físico removido ou marcado órfão (resolve [G-07]) |

### 15.4 Testes de migração do piloto (`T-MIG`)

| ID | Verifica |
|---|---|
| T-MIG-01 | `scripts/migra-piloto` roda sobre `dados-demo.json` **e** sobre um *dump* real (anonimizado) sem erro e **é idempotente** (2× = mesmo estado) |
| T-MIG-02 | Contagens por coleção iguais (origem × destino) |
| T-MIG-03 | **Nenhum nome ficou sem id** (`coordLimeira`, `autor`, `quem`, `aprovPor`, `resp`); casos ambíguos vão para relatório, não são adivinhados |
| T-MIG-04 | Valores monetários em **centavos** sem perda (`valor` = `area × precoM2[plano]` recomputado bate com o gravado; divergência vira relatório) |
| T-MIG-05 | Arquivos: SHA-256 e tamanho do disco = banco; arquivos sem registro e registros sem arquivo listados |
| T-MIG-06 | **Relatório lado a lado** (dump do piloto × banco novo) para uma amostra de clientes e projetos, por perfil: mesmos itens visíveis, mesmos valores e parcelas, mesmas datas | Zero diferença não explicada no relatório |
| T-MIG-07 | aplicar todas as migrações → reverter a última (se a ferramenta suportar) → reaplicar, em banco com dados |

### 15.5 Pipeline de CI (obrigatório antes de qualquer *merge*)

```
análise estática/tipos → unit → integração (SGBD real) → permissões → paridade (`T-PAR`) → e2e
→ migrações (upgrade/downgrade/check drift) → segurança (vulnerabilidades de dependências e imagem, testes SEG) → cobertura RN → build da imagem
```
Noturno: restauração do backup (OP-08), testes de desempenho e varredura completa de permissões.

### 15.6 Critérios de aceite do back-end (Definition of Done global)

O back-end definitivo é **aceito** quando **todos** forem verdadeiros:

1. Todos os requisitos `DEVE` dos §3, §7, §8 e §12 implementados e testados (rastreabilidade RN → teste).
2. `T-PERM`, `T-PAR-*`, `T-E2E`, `T-CONC-*`, `T-MIG-*` e os cenários do piloto reescritos **verdes**.
3. O **ciclo de vida completo de um projeto** (pedido → proposta → contrato → pagamento → projeto → etapas → aprovação → conclusão → arquivamento) roda **só pela API `/api/v1`** nos 4 perfis (`T-E2E`), e o OpenAPI publicado descreve exatamente o que foi implementado.
4. Regras que viviam só no navegador `[FRONT]` estão **no servidor** e **bloqueiam** (nenhuma depende de `REGRAS_MODO`): valor da proposta, *gate* de pagamento, parcelas 40/30/30, prazos, `entregaCompletaEm`, arquivamento.
5. Nenhum endpoint vaza dado de outro cliente ou valores a quem não pode vê-los ([G-01], [G-02]).
6. **Restauração de backup ensaiada** com sucesso, tempo registrado (OP-08).
7. Implantação em homologação por `scripts/deploy.sh`, com migrações versionadas e *rollback* ensaiado; **ensaio de *cutover*** concluído com sucesso (§16.3). A entrada em **produção** só ocorre no *cutover*, depois do front novo.
8. `docs/DIVERGENCIAS.md` e `docs/SUPOSICOES.md` revisados e aprovados pelo responsável; decisões `D-nn` bloqueantes respondidas.

---

## 16. Plano de implementação em fases

> **Regra do plano:** cada fase termina **em homologação estável**, com testes verdes e OpenAPI atualizado. **Nada vai para produção antes do *cutover*** (§16.3): produção continua sendo o piloto. Não iniciar a fase *n+1* sem o *Definition of Done* da fase *n*. O agente deve **parar e perguntar** se uma fase exigir decisão `D-nn` ainda aberta (§0.4).

| Fase | Entrega | Depende de | Definition of Done (resumo) |
|---|---|---|---|
| **0 — Fundação** | `git init`; **projeto novo na tecnologia escolhida** ([D-01]) com a estrutura do §11.3; `config` validado (INF-08); **prova de conceito** da tecnologia e do acesso a dados (§2.2, [D-16]); migrações versionadas com esquema inicial **derivado do §5** (não do piloto); *fixtures* do piloto geradas (ADR-13); CI (INF-10); `Clock`; `permissoes.pode()` + `T-PERM` (esqueleto); logs JSON; `/saude` e `/saude/profunda`; `docker-compose` com `app`/`worker`/`db`; **homologação no ar**; backup + **primeiro ensaio de restauração** | — | CI verde; deploy por script; restore ensaiado; piloto intocado e em produção; `docs/openapi.json` publicado |
| **1 — Identidade e cadastros** | M1 e M2: login/logout/sessões, convite, esqueci/redefinir, bloqueio progressivo (SEG-06), perfis, clientes, equipe, pessoas, e-mails de contrato; `usuarios` com id estável; `aceites` (termos) | 0 | Testes M1/M2 e `T-PERM` dessas ações; XSS/IDOR de cadastros cobertos; `T-PAR-VIS` para essas entidades |
| **2 — Pedidos, propostas e contratação** | M3, M4, M5: pedido, proposta (valor **calculado no servidor em centavos**), plano/disciplinas, revisões, envio, aceite, contrato, assinatura (adaptador `manual`), parcelas, comprovante, pagamento (adaptador `manual`), iniciar projeto; **corrige [G-01]–[G-03]** | 1 | RN-PRO/CTR/FIN verdes; valor nunca vem do cliente; Limeira não-Master não vê valores; `T-PAR-REGRAS` de valores e prazos |
| **3 — Projetos, etapas, notas e aprovações** | M6, M7, M8: projeto, cronograma (Anexo 18.2/18.3), etapas, revisões P/C/R, notas com **vez**, aprovações S1–S4/A1–A3, *gate* de pagamento no servidor, pausa por parcela vencida, replanejamento; **corrige [G-04], [G-06]** | 2 | RN-PRJ/APR/NOT/PRZ verdes; `T-CONC-01/05`; `T-PAR-CRONO`; algoritmos do Anexo 18.3 com testes de propriedade |
| **4 — Arquivos e documentos** | M9: upload em *streaming*, storage atômico (resolve [G-07]), nomenclatura ISO 19650, pranchas (regex), conjuntos/pasta zip, conteúdo ativo isolado (SEG-12), ClamAV [D-12], proposta HTML, `/leitor/…` estático; **corrige [G-08]** | 2–3 | RN-DOC/ARQ verdes; `T-CONC-04/08`; teste de 500 MB; limpeza de órfãos |
| **5 — Financeiro e conclusão** | M10, M11: painel, cobrança, confirmação, relatórios; conclusão do projeto; `entregaCompletaEm` no servidor; arquivamento (60 dias corridos). **Fim da Fase 5 = ciclo completo por API** e **primeiro ensaio de migração** com *dump* real do piloto | 2–4 | RN-FIN/ARQ completos; `T-E2E` do ciclo de vida inteiro; **`T-MIG` verdes** no ensaio |
| **6 — Rotinas, notificações e provedores** | M12: `outbox` transacional, n8n (HMAC), SMTP via outbox, sininho, todos os jobs do §10 (corrige [G-14]); **adaptadores** de assinatura/pagamento (`provedor`) conforme [D-04]/[D-05] | 5 | T-CONC-06; entrega ao menos uma vez com idempotência; nenhum token em log ([G-13]) |
| **7 — IFC no servidor (opcional)** | Conversão para `.frag`, miniaturas, indexação de BCF, armazenamento de tópicos (`leitor-ifc`); endpoints do §8.3 | 4 | Leitor abre modelo de 500 MB estável; protocolo `postMessage` preservado (Anexo 18.7) |
| **8 — Endurecimento** | MFA (SEG-16), CSP estrita (SEG-05/[D-15]), limites de corpo (SEG-19), métricas (OP-03), S3 opcional (INF-13), pentest, teste de carga | 5–6 | Checklist SEG completo; documentação final (OpenAPI, runbooks) |
| **9 — *Cutover*** | Executar o §16.3: ensaios finais com *dump* fresco, janela de manutenção, congelamento do piloto, migração definitiva, validação, troca de rota, período de observação e desligamento do piloto | 8 **e front novo pronto** | Checklist do §16.3 cumprido; piloto em modo somente leitura por 30 dias e depois arquivado |

### 16.1 Ordem interna recomendada em cada fase

`migração → modelo → função pura de domínio + teste → caso de uso/comando → rota → evento/outbox → permissão (`T-PERM`) → teste de paridade/cenário (`T-PAR`, `T-E2E`)`.

### 16.2 Entregáveis de documentação (contínuos)

`docs/adr/*.md` (decisões novas) · `docs/SUPOSICOES.md` · `docs/DIVERGENCIAS.md` · `docs/openapi.json` (gerado) · `docs/runbooks/*.md` · `docs/lgpd.md` · `README.md` atualizado (instalação, variáveis, deploy, restore).

### 16.3 Plano de *cutover* (migração única)

**Pré-condições:** Fases 0–8 concluídas; **front novo** aprovado em homologação; `T-MIG` verdes; restauração de backup ensaiada; responsável do negócio e jurídico informados ([D-13]).

| Etapa | Ação | Critério |
|---|---|---|
| **1. Ensaios** (≥ 2, em homologação) | Migrar um *dump* **fresco** do piloto; rodar `T-MIG-*`, relatório lado a lado (T-MIG-06) e `T-E2E` sobre os dados migrados; **medir o tempo** total | Zero diferença não explicada; tempo cabe na janela |
| **2. Aviso** | Comunicar clientes e equipe (data, duração, o que muda, nova URL de login se houver) | Aviso com ≥ 7 dias |
| **3. Janela** | Fora do horário comercial (preferencialmente fim de semana, longe da rotina das 06:40) | — |
| **4. Congelar o piloto** | Piloto em **somente leitura** (bloquear escritas; manter leitura); **backup completo** do banco e dos arquivos do piloto, com cópia fora da VPS | Backup restaurável |
| **5. Migrar** | `scripts/migra-piloto` definitivo; copiar arquivos; recalcular `sequencias`; relatório de itens não migrados | **Zero** item descartado em silêncio |
| **6. Validar** | Contagens, totais financeiros, SHA-256 de arquivos, amostra lado a lado por perfil, *smoke test* com cada perfil | Tudo conferido e assinado pelo responsável |
| **7. Trocar** | Apontar `cde.limeira.eng.br` para o sistema novo (rótulos do Traefik); reemitir convites pendentes; ligar `worker` e rotinas | `/saude/profunda` verde |
| **8. Observar** | 72 h de atenção reforçada (alertas OP-04/05, logs, canal de suporte) | Sem incidente de severidade alta |
| **9. Encerrar** | Piloto em somente leitura por **30 dias**, depois arquivado (dump criptografado guardado conforme retenção do §12.2) | — |

**Reversão (*rollback*):** decidida **na etapa 6**. Se a validação falhar, o piloto volta a aceitar escrita e **nada** do sistema novo é usado. **Depois da etapa 7 não há reversão sem perda**: escritas feitas no sistema novo **não** voltam ao piloto (não existe sincronização reversa). Por isso a decisão de seguir é explícita, registrada e tomada pelo responsável.

**Riscos do corte (resumo):** divergência de dados; senhas/convites; links de arquivos; rotinas rodando em duplicidade (nunca ligar os jobs do piloto e do novo ao mesmo tempo — desligar o cron do piloto na etapa 4).

---

## 17. Decisões abertas, lacunas do piloto e riscos

### 17.1 Decisões abertas (`D-nn`)

> O agente **segue o padrão sugerido** e **registra a suposição** em `docs/SUPOSICOES.md`, **exceto** as marcadas **BLOQUEIA**, que exigem resposta do responsável antes da fase indicada.

| ID | Pergunta | Padrão adotado até haver resposta | Bloqueia |
|---|---|---|---|
| **D-01** | **Tecnologia do back-end** (linguagem, framework, SGBD): **escolha do implementador**, pelos critérios do §2.2, registrada em ADR. O documento **não prescreve** nenhuma | Nenhuma preferida; a escolha precisa ser sustentável pela equipe | **BLOQUEIA** Fase 0 |
| **D-02** | O perfil **financeiro** vê **todos** os projetos do cliente (comportamento do piloto) ou só os atribuídos? | Vê todos (piloto) | Fase 3 |
| **D-03** | **Feriados** entram nos dias úteis? Nacionais apenas ou também municipais (Limeira/SP)? | Só fins de semana; tabela `feriados` pronta, vazia | Fase 3 |
| **D-04** | **Provedor de assinatura** (D4Sign, Clicksign, Autentique, ZapSign…) e política de validade jurídica | Modo `manual` (Limeira anexa o PDF assinado; Master do cliente confirma) | **BLOQUEIA** Fase 6 (apenas o adaptador `provedor`) |
| **D-05** | **Meio de cobrança** (PIX, boleto, cartão; provedor/PSP) e conciliação | Modo `manual` (comprovante enviado pelo cliente, confirmado pelo financeiro) | **BLOQUEIA** Fase 6 |
| **D-06** | **Prazo de aprovação da etapa executivo** (`prazoAprovacao.executivo` nunca é definido no piloto — [G-14]) | Definir como as demais etapas: compartilhamento + 5 d.u. | Fase 3 |
| **D-07** | **MFA (TOTP)** para a Limeira e para Masters de clientes | Obrigatório para Master/Gerência Limeira na Fase 8; opcional ao cliente | Fase 8 |
| **D-08** | Consulta de **CNPJ** (BrasilAPI): no navegador (como hoje) ou no servidor? | Navegador, com digitação manual de *fallback*; CSP permite o domínio | Fase 1 |
| **D-09** | O cliente **precisa conferir/baixar** itens da etapa antes de aprovar (regra hoje só no front)? | **Sim, no servidor**, registrando `visto_em` por item | Fase 3 |
| **D-10** | **Origem separada** para arquivos com conteúdo ativo (HTML/SVG)? | Sim: subdomínio sem cookies (`arquivos.cde…`) | Fase 4 |
| **D-11** | **Upload retomável** (tus/partes) para IFC > 100 MB? | Upload simples em *streaming* na Fase 4; retomável como melhoria | Fase 4 |
| **D-12** | **Antivírus (ClamAV)** nos envios do cliente | Sim, assíncrono: arquivo `em_quarentena` até a varredura | Fase 4 |
| **D-13** | **Prazos de retenção** e textos de termos/política (jurídico/LGPD) | Defaults do §12.2 | Antes da produção |
| **D-14** | **RPO/RTO** aceitáveis e destino do backup externo | RPO 24 h / RTO 4 h; destino a definir | Fase 0 |
| **D-15** | Separar o portal em HTML + estáticos para viabilizar **CSP estrita** | Manter HTML único até a Fase 8 | Fase 8 |
| **D-16** | **Estratégia de acesso a dados e de migrações** (critérios no §2.2, item 3) | Decidir após a prova de conceito de um dia; sem criação automática de esquema | **BLOQUEIA** Fase 0 |
| **D-17** | ~~Camada de compatibilidade com o front v39~~ **Decidido pelo responsável: cutover único** (ADR-05). Sem `/api/estado`, `/api/mudancas` nem `/api/sincroniza`; piloto atende o front v39 até o front novo | — | Resolvida |

### 17.2 Lacunas e fragilidades do piloto (`G-nn`) — o que o back definitivo corrige

> Tom direto, como combinado: estes são **riscos reais** do piloto. Cada um tem correção atribuída a uma fase.

| ID | Lacuna | Risco | Correção | Fase |
|---|---|---|---|---|
| **G-01** | A equipe da Limeira vê **todas** as propostas e valores | Vazamento interno de informação comercial | Visibilidade por papel/atribuição (RN-VIS) | 2 |
| **G-02** | Valores enviados a Limeira **não-Master** | Idem | Projeção sem `valor`/parcelas para quem não pode | 2 |
| **G-03** | `valor` calculado **no navegador** e aceito pelo servidor | Qualquer cliente HTTP grava qualquer valor | Servidor calcula em centavos (`área × preço_m²[plano]`) | 2 |
| **G-04** | *Gate* de pagamento e `entregaCompletaEm` só no front | Burlar bloqueio de etapa/arquivamento via API | Regras no servidor (RN-FIN/RN-APR/RN-ARQ) | 3–5 |
| **G-05** | Identidade por **nome** (`coordLimeira`, `autor`, `quem`) | Homônimos, renomeação quebra vínculos e permissões | Ids estáveis + *snapshot* de nome no histórico | 1 |
| **G-06** | Cliente consegue pôr nota em `enviada` via API (a UI nunca oferece) | Contornar a máquina de estado | Transições validadas por papel (§6.4) | 3 |
| **G-07** | Upload e gravação do documento **não são atômicos** | Arquivo órfão ou documento apontando para arquivo inexistente | Transação + *outbox* de remoção + coletor de órfãos | 4 |
| **G-08** | Upload da Limeira permissivo (tipo/tamanho) | Arquivo malicioso/corrompido no projeto | Allowlist + *magic bytes* + ClamAV (SEG-11) | 4 |
| **G-09** | `date.today()` em contêiner **UTC** | Rotina das 06:40 enxerga o "dia" errado; prazos erram por 1 dia | `Clock` com `America/Sao_Paulo` (ADR-07) | 0 |
| **G-10** | `DIAS_ARQUIVO` duplicado (front e back) | Divergência silenciosa | Uma constante, do servidor (Anexo 18.1) | 5 |
| **G-11** | Constantes de prazo espalhadas | Impossível auditar/alterar | arquivo único de configuração de regras (RN-PRZ-06) | 0 |
| **G-12** | `create_all()` sem migrações | Impossível evoluir o esquema com dados | Migrações versionadas; sincronização automática de esquema (a partir do modelo, em tempo de execução) proibida | 0 |
| **G-13** | Link de convite **gravado em log** quando o SMTP falha | Segredo (token) em log | `outbox` + nunca logar token (SEG-17) | 6 |
| **G-14** | `prazoAprovacao.executivo` nunca definido | Sem lembretes da etapa executivo | [D-06] | 3 |
| **G-15** | `--forwarded-allow-ips='*'` | Qualquer contêiner da rede `proxy` forja o IP de origem | Restringir ao Traefik (SEG-18) | 0 |
| **G-16** | Restauração de backup **nunca testada** | Backup inútil quando mais se precisa | OP-08 (ensaio mensal + CI) | 0 |
| **G-17** | Bloqueio fixo (15 min após 5 erros) **por e-mail** | Terceiro bloqueia a conta de qualquer pessoa (negação de serviço) | Limite por IP **e** e-mail, progressivo (SEG-06) | 1 |
| **G-18** | Sem pipeline de CI e sem repositório git | Regressões chegam à produção | INF-10 | 0 |
| **G-19** | VPS única, backup só local | Perda total em falha do servidor | Cópia off-site (OP-07) | 0 |
| **G-20** | Sem limite de corpo/itens em `sincroniza` e demais rotas | Esgotamento de memória/disco por um usuário autenticado | SEG-19 | 8 |

### 17.3 Riscos do projeto

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| **Regras `[FRONT]` mal portadas** (código do protótipo tem ~5.000 linhas de JS com regras implícitas) | Alta | Alto | Cada RN referencia a função de origem; testes de tabela com casos extraídos do protótipo; *fixtures* do piloto (`T-PAR`); revisão de cada RN com o dono do negócio |
| **Migração de dados com nomes ambíguos** | Média | Alto | Relatório de ambiguidades; nunca "adivinhar"; ensaio em homologação com *dump* real |
| **Back validado sem o front real**: incompatibilidade de interface só aparece no fim | Alta | Alto | `T-E2E` por API; OpenAPI publicado desde a Fase 0; **recomendado construir o front por fatias**, logo após cada fase, contra a homologação; homologação navegável (documentação interativa da API, restrita) |
| **Falha ou perda de dados no *cutover*** | Média | Alto | Ensaios com *dumps* frescos; congelamento do piloto; backup antes de migrar; decisão explícita de seguir na etapa 6 (§16.3) |
| **Piloto muda durante a construção** (correções e dados) | Alta | Médio | Piloto congelado em funcionalidades; correções registradas em `DIVERGENCIAS.md`; migração reexecutável |
| **Armazenamento de IFC cresce mais que o disco da VPS** | Alta | Médio | Monitorar (INF-13); política de retenção; migrar para S3 |
| **VPS compartilhada** (OpenProject/Rocket.Chat/n8n) sob carga | Média | Médio | Limites de recursos (INF-04); métricas; considerar VPS dedicada |
| **Validade jurídica da assinatura/pagamento "manual"** | Média | Alto | Decidir [D-04]/[D-05] cedo; jurídico valida o fluxo `manual` |
| **Ponto único de falha (uma pessoa conhece o sistema)** | Média | Alto | Documentação (§16.2), runbooks, ADRs |
| **LGPD (dados de clientes e arquivos de projeto)** | Média | Alto | §12.2; inventário; retenção automatizada |
| **Deriva do documento** (spec ≠ código) | Média | Médio | RN↔teste automatizado; `DIVERGENCIAS.md`; revisão a cada fase |
| **Reescrever as regras do piloto em outra linguagem** (semânticas diferentes de data, arredondamento e concorrência) | Média | Alto | §2.3; *fixtures* do piloto (ADR-13); testes de tabela e de propriedade; prova de conceito antes de modelar |

---

## 18. Anexos

### 18.1 Quadro de constantes e prazos (**um único arquivo de configuração**: `config/regras`)

| Constante | Valor | Unidade | Uso | Origem |
|---|---|---|---|---|
| `PRAZO_RESP_PEDIDO` | 2 | d.u. | Limeira responde ao pedido de proposta | `[FRONT]` |
| `PRAZO_REVISAO_PROPOSTA` | 2 | d.u. | Limeira revisa proposta após pedido de ajuste | `[FRONT]` |
| `PRAZO_ENVIO_CONTRATO` | 1 | d.u. | Limeira envia o contrato após o aceite | `[FRONT]` |
| `TOL_ASSINATURA` | 3 | d.u. | Prazo para o cliente assinar | `[FRONT]` |
| `TOLERANCIA_PAG` | 3 | d.u. | Prazo para pagar a parcela | `[FRONT]` |
| `TOL_INICIO` | 2 | d.u. | Início do projeto após o pagamento | `[FRONT]` |
| `PRAZO_CONFIRMA_COMPROVANTE` | 1 | d.u. | Financeiro confirma o comprovante | `[FRONT]` |
| `PRAZO_RESP` (nota) | 2 (5 na fase executivo) | d.u. | Resposta a nota na vez de quem deve | `[FRONT]` |
| `PRAZO_APROVACAO_CLIENTE` | 5 | d.u. | A contar do compartilhamento da revisão | `[FRONT]` |
| `PRAZO_PUBLICAR` | 2 | d.u. | Publicar C/A2 | `[FRONT]` |
| `PRAZO_DECIDIR_REPLANEJAMENTO` | 1 | d.u. | Decisão do pedido de replanejamento | `[FRONT]` |
| `PRAZO_CONFERE_REQ` | 2 | d.u. | Conferência de arquivo REQ | `[FRONT]` |
| `DIAS_ARQUIVO` | 60 | dias **corridos** | Arquivamento após `entregaCompletaEm` | `[PILOTO]` |
| `PARCELAS` | 40 / 30 / 30 % | — | Assinatura · aprovação do básico · aprovação do executivo | `[FRONT]` |
| `PLANOS` | Lite · Full · Ultra | — | Preço por m² **por proposta**; `valor = área × precoM2[plano]` | `[FRONT]` |
| `DISCIPLINAS` | Lite: ARQ, EST · Full/Ultra: ARQ, EST, HID, ELE | — | Disciplinas contratadas por plano | `[FRONT]` |
| `PESOS_ETAPAS` | [4, 6, 6, 8, 2] | — | Cronograma (Anexo 18.2) | `[FRONT]` |
| `SEMANAS_PADRAO` | 26 | semanas | Duração default do projeto | `[FRONT]` |
| `CODIGO_PROJETO` | 3–6 dígitos, único | — | Identificador do projeto | `[FRONT]` |
| `SESSAO_HORAS` | 72 | h | Validade da sessão | `[PILOTO]` |
| `CONVITE_HORAS` | 72 | h | Validade do convite (uso único) | `[PILOTO]` |
| `SENHA_MIN` | 10 | caracteres | Com letras e números | `[PILOTO]` |
| `BLOQUEIO_LOGIN` | 5 erros → 15 min | — | Revisar por [G-17] | `[PILOTO]` |
| `MAX_UPLOAD_MB` | por `.env` | MB | Limite de upload | `[PILOTO]` |

> *d.u.* = dia útil (segunda a sexta; feriados [D-03]). Todas as constantes de dias úteis **são lidas** pelo servidor e **expostas** ao front por `GET /api/config` (somente leitura) para que a interface **não duplique** valores ([G-10], [G-11]).

### 18.2 Cronograma inicial (`etapas_de`) e criação do projeto

Algoritmo do protótipo (`etapasDe(ini, semanas)`), a ser reproduzido **exatamente**:

```
PESOS = [4, 6, 6, 8, 2]
NOMES = ["Estudo preliminar", "Projeto conceitual", "Projeto básico", "Projeto executivo", "Entrega final"]

# datas de negócio = data de calendário; soma_dias opera em dias corridos, sem fuso
função etapas_de(ini, semanas):
    tot = soma(PESOS)                                        # 26
    a = ini; saida = []
    para i em 0..4:
        w = máx(1, arredonda(semanas * PESOS[i] / tot))      # semanas da etapa
        saida += { nome: NOMES[i], ini: a, fim: soma_dias(a, w*7 - 3) }
        a = soma_dias(a, w*7)                                # próxima etapa começa na semana seguinte
    devolve saida
```
- **Arredondamento:** o protótipo (JavaScript) usa `Math.round` (`.5` para cima); `arredonda()` deve reproduzir isso (`piso(x + 0,5)` para valores positivos). Com os pesos atuais (4, 6, 6, 8, 2; total 26) `semanas × peso / 26` nunca termina em `.5`, então o caso de meio é hoje inalcançável — mas **mudar um peso** o tornaria possível. Cobrir com teste que compare `etapasDe` com uma tabela extraída do protótipo para `semanas` de 4 a 60.
- `fim = ini + w*7 − 3` ⇒ com `ini` numa segunda-feira, `fim` é a **sexta** da última semana da etapa. Se `ini` **não** for segunda, o `fim` não será sexta: o protótipo **não normaliza**; registrar como comportamento atual e **validar com o dono do negócio** (sugestão: normalizar `ini` para o próximo dia útil — [D-03]).
- A soma das semanas pode **diferir** de `semanas` por causa do arredondamento e do mínimo de 1; é o comportamento do protótipo.
- A etapa **"Entrega final"** faz parte do cronograma, mas **não** tem ciclo de aprovação S/A (o ciclo cobre `preliminar → conceitual → basico → executivo`, §6.3). Confirmar em `app.js` antes de modelar.
- **Criação do projeto** (RN-CTR-10, uma transação): gerar `etapas` (5 linhas), `responsaveis` por disciplina do plano, documento de *briefing* pendente, parcelas, `projeto_log` e eventos.

### 18.3 Algoritmos de prazo e relógio

> Os nomes de funções nos anexos (`dias_uteis`, `uteis_entre`, `etapas_de`…) são **ilustrativos**; usar a convenção de nomes da tecnologia escolhida.

**18.3.1 `dias_uteis(iso, n)`** (protótipo `diasUteis`): parte do dia **seguinte** a `iso` e conta `n` dias de segunda a sexta; devolve a data. `dias_uteis(sexta, 1) = segunda`. `uteis_entre(a, b)`: quantidade de dias úteis em `(a, b]`. Ambas em `dominio/prazos`, com testes de propriedade; **feriados** consultados em `feriados` quando houver [D-03].

**18.3.2 Prazo de nota** (`prazoNota`):
- Nota **da Limeira** com status `respondida` (aguarda o cliente): `dias_uteis(data da última mensagem da Limeira, PRAZO_RESP[fase])`.
- Nota `aberta` ou `enviada` (na vez da Limeira): base = `enviada` ? data do pedido : **a mais recente** entre a data da nota e as respostas do cliente; prazo = `dias_uteis(base, PRAZO_RESP[fase])`, **deslocado pelas pausas do projeto** (`comPausas`).
- Fase `executivo` usa **5** d.u.; demais **2**.

**18.3.3 Espera do cliente / da Limeira** (`esperaDoCliente`, `esperaDaLimeira`, `recorta`):
1. Para cada nota/evento, gerar **intervalos** `[inicio, fim)` em que a bola está com a parte.
2. **Recortar** cada intervalo ao período de interesse (da revisão ao hoje/ao fim).
3. **Ordenar e mesclar** intervalos sobrepostos (a união, nunca a soma).
4. Contar **dias úteis** da união.
5. `prazo_aprovacao(fase) = dias_uteis(compartilhamento, 5) + espera_da_limeira_em_d_u` — o cliente **não perde prazo** enquanto a Limeira o faz esperar (RN-PRZ-02).

**18.3.4 Cronograma planejado × realizado × previsão** (`cronograma`, RN-PRZ-03):
```
para cada etapa i, em ordem:
  se concluída:       atraso_i = real_fim - fim            (pode ser negativo = adiantado)
  se em andamento:    previsao_fim = real_ini + duração + espera_da_limeira   (nunca antes de hoje)
  se futura:          ini' = ini + atraso acumulado da anterior; fim' = fim + o mesmo
  se presa a pagamento (etapa executivo sem parcela 2 paga): ini' = max(ini', hoje)
atraso_cli = soma da espera do CLIENTE (aprovação vencida + pausa por parcela + pagamento)  → contado à parte
```
O `atraso_cli` **nunca** é somado ao atraso da Limeira (distinção contratual: quem atrasou).

**18.3.5 Pausa derivada:** o projeto está **pausado** enquanto houver parcela **vencida** e não paga; a pausa desloca prazos (`comPausas`) e bloqueia o início do executivo (*gate*). O servidor calcula a pausa — o front só exibe.

**18.3.6 Regra de arquivamento:** `hoje (SP) − entregaCompletaEm ≥ 60 dias corridos` ⇒ arquivar (job 06:40, idempotente). `entregaCompletaEm` é gravado **pelo servidor** quando a conclusão é confirmada.

### 18.4 Mapeamento das coleções do piloto → tabelas

| Coleção (piloto) | Tabela(s) definitiva(s) | Observações |
|---|---|---|
| `clientes` | `clientes`, `cliente_emails_contrato` | `contratoEmails` vira tabela; CNPJ validado |
| `equipe` | `usuarios` (`tipo='limeira'`), `equipe_papeis` | Perfil `master/gerencia/equipe/financeiro` |
| `pessoas` | `usuarios` (`tipo='cliente'`), `usuario_cliente` | Perfil `master/equipe/financeiro`; vínculo a cliente |
| `contratoEmails` | `cliente_emails_contrato` | Destinatários do contrato |
| `propostas` | `pedidos`, `propostas`, `proposta_revisoes`, `contratos`, `contrato_assinaturas`, `parcelas`, `comprovantes` | campo JSON só para `conteudo.campos` (formulário livre) |
| `projetos` | `projetos`, `etapas`, `etapa_revisoes`, `aprovacoes`, `responsaveis`, `projeto_log`, `replanejamentos` | Cronograma materializado + calculado |
| `pedidos` | `pedidos` | Criação por Master/financeiro (RN-PRO) |
| `avisos` | `avisos` (sininho) | Por usuário; lido/não lido |
| `estado` | `estado_ui` (por usuário) | Preferências de navegação; **sem** regra de negócio |
| `prefs` | `preferencias_usuario` | |
| `registros`, `versoes` | **não existem** no sistema novo; `versoes` do piloto vão para `legado_versoes` (somente leitura, auditoria) na migração | Ver §5.4 |
| `eventos` | `eventos` (append-only) | + `outbox` |
| `arquivos` | `arquivos`, `arquivo_vinculos` | `sha256`, `tamanho`, `chave_storage`, `status_varredura` |
| `usuarios`, `sessoes` | `usuarios`, `sessoes`, `convites`, `redefinicoes_senha` | Token só em *hash* |
| `envios_n8n` | `outbox` | Entrega **ao menos uma vez** + idempotência |

### 18.5 Variáveis de ambiente (validadas na partida — INF-08)

| Variável | Obrig. | Exemplo / padrão | Descrição |
|---|---|---|---|
| `ENV` | sim | `producao` · `homologacao` · `dev` | Ativa as recusas de segurança em produção |
| `DOMINIO` | sim | `cde.limeira.eng.br` | Host do roteador Traefik |
| `URL_PUBLICA` | sim | `https://cde.limeira.eng.br` | Links de e-mail, *Origin* permitida |
| `TRAEFIK_ENTRYPOINT` | sim | (copiar do OpenProject) | Nome do *entrypoint* HTTPS |
| `TRAEFIK_CERTRESOLVER` | sim | (copiar do OpenProject) | Nome do *certresolver* |
| `BANCO_SENHA` | sim | (segredo, ≥ 24 chars) | Senha do papel do banco |
| `DATABASE_URL` | sim | string de conexão do SGBD escolhido | Papel **sem DDL** (SEG-15) |
| `DATABASE_URL_MIGRACAO` | deploy | papel com DDL | Usado só pela ferramenta de migração |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` | sim | `cde@limeira.eng.br` | E-mail transacional (INF-11) |
| `N8N_WEBHOOK` | não | URL | Destino dos eventos (outbox) |
| `N8N_SEGREDO` | se `N8N_WEBHOOK` | (segredo) | HMAC `X-CDE-Assinatura` |
| `SESSAO_HORAS` | não | `72` | |
| `CONVITE_HORAS` | não | `72` | |
| `MAX_UPLOAD_MB` | não | `512` | Alinhar com Traefik (INF-03) |
| `COOKIE_SEGURO` | sim | `true` | `false` proibido em produção |
| `CONTATO_NOME` `CONTATO_EMAIL` `CONTATO_TEL` | não | | Exibidos no portal |
| `DOMINIO_LIMEIRA` | sim | `limeira.eng.br` | Domínio que identifica contas da Limeira |
| `ASSINATURA_MODO` | sim | `manual` · `provedor` · `simulada` | `simulada` **proibido** em produção |
| `PAGAMENTO_MODO` | sim | `manual` · `provedor` · `simulada` | idem |
| `ARMAZENAMENTO` | não | `disco` (padrão) · `s3` | INF-13 |
| `ARQUIVOS_DIR` | se `disco` | `/dados/arquivos` | Volume `cde_arquivos` |
| `CLAMAV_HOST` | se [D-12] | `clamav:3310` | Varredura |
| `TRUST_PROXY` | sim | IP/CIDR do Traefik | **Nunca** `*` nem `true` (SEG-18) |
| `PORT` | não | `3000` | Porta interna da aplicação |
| `LOG_NIVEL` | não | `INFO` | |
| `TZ` | sim | `America/Sao_Paulo` | |


> **Proibido** versionar `.env` ou usar `dados-demo.json` fora de dev/homologação. `.env.example` lista **nomes sem valores reais**.

### 18.6 Convenções de nomes e disciplinas

- **Disciplinas (siglas):** `ARQ` arquitetura · `EST` estrutura · `HID` hidrossanitário · `ELE` elétrico.
- **Nomenclatura ISO 19650 de documentos:** `PROJETO-ORIGINADOR-VOLUME-NÍVEL-TIPO-DISCIPLINA-NÚMERO` (ex.: `1234-LIM-XX-XX-BR-CRD-0001` para o *briefing* pendente).
- **Prancha (arquivo PDF):** deve casar `^(?P<pid>[^-]+)-LIM-[A-Z0-9]{2}-[A-Z0-9]{2}-DR-(?P<sg>[A-Z]{3})-\d{4}_(?P<rev>[A-Z]\d{2})\.pdf$` — `pid` = código do projeto; `sg` = sigla da disciplina (deve existir no plano contratado); `rev` = revisão (`P01`, `C01`, `R01`…). Nome fora do padrão ⇒ **rejeitar** com erro `nome_invalido`.
- *(A sintaxe de grupos nomeados da expressão regular acima varia por linguagem; o que importa é o formato do nome.)*
- **Revisões:** `P` preliminar · `C` conceito/aprovação · `R` revisão.
- **API:** `snake_case` nas rotas e nos campos (o piloto usa `camelCase`; **não** há camada que o preserve).
- **Banco:** tabelas e colunas em `snake_case` pt-BR sem acento; chaves primárias `id` (`uuid`); `criado_em`, `atualizado_em`, `removido_em` (*soft delete* só onde o §5 permitir).

### 18.7 Protocolo `postMessage` do leitor IFC (resumo)

O leitor (`leitor-ifc`, That Open + web-ifc, BCF 2.1/3.0) abre em moldura do portal com `?portal=1` e conversa por `window.postMessage` (mesma origem). O back **não** implementa o protocolo, mas **deve** permitir:
- servir `/leitor/…` com os cabeçalhos do INF-14 e permitir a **moldura do mesmo site** (SEG-05);
- servir o modelo por `GET /arquivos/{id}` com suporte a `Range` e autorização por objeto;
- persistir **notas** que vêm do leitor com: `vp` (ponto de vista), `guids` (elementos IFC), `camadas`, `corte {n, c}` (plano de corte: normal e constante), e **âncora de PDF**; validação de tamanho e de tipos (SEG-08);
- (Fase 7) armazenar `.frag`/miniaturas e tópicos BCF.

> **O agente deve ler** `reader/src/portal.ts` (antes `leitor-ifc/leitor-ifc/src/portal.ts`) (cabeçalho do protocolo) e `README.md` antes de qualquer trabalho da Fase 7 — este anexo é apenas um resumo.

### 18.8 Esqueleto de `docker-compose.yml` (ilustrativo e neutro)

Docker e Traefik são **restrições do ambiente existente** (VPS com OpenProject, Rocket.Chat e n8n atrás do mesmo Traefik). Tudo entre `<…>` depende da tecnologia escolhida e **não** é prescrito.

```yaml
name: cde

services:
  db:
    image: <imagem do SGBD escolhido, versão fixa>
    restart: unless-stopped
    environment:
      TZ: America/Sao_Paulo              # + variáveis do SGBD (usuário de migração, senha via segredo)
    volumes:
      - banco:<diretório de dados do SGBD>
    networks: [interna]
    healthcheck:
      test: ["CMD-SHELL", "<verificação de prontidão do SGBD>"]
      interval: 10s
      timeout: 5s
      retries: 5
    mem_limit: 1g

  app:
    build: .
    restart: unless-stopped
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
    volumes:
      - arquivos:/dados/arquivos
    networks: [interna, proxy]
    command: ["<comando da entrada HTTP>"]
    deploy:
      replicas: 2                        # ≥ 2 instâncias (INF-06); sem estado em memória
    healthcheck:
      test: ["CMD", "<comando que consulta GET /saude e sai com 0 se ok>"]
      interval: 30s
      timeout: 5s
      retries: 3
    mem_limit: 1g
    labels:
      - traefik.enable=true
      - traefik.docker.network=proxy
      - traefik.http.routers.cde.rule=Host(`${DOMINIO}`)
      - traefik.http.routers.cde.entrypoints=${TRAEFIK_ENTRYPOINT}
      - traefik.http.routers.cde.tls.certresolver=${TRAEFIK_CERTRESOLVER}
      - traefik.http.services.cde.loadbalancer.server.port=${PORT}

  worker:
    build: .
    restart: unless-stopped
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
    volumes:
      - arquivos:/dados/arquivos
    networks: [interna]
    command: ["<comando da entrada do worker>"]
    mem_limit: 512m

volumes:
  banco:
  arquivos:

networks:
  interna:
  proxy:
    external: true
```
> **Conferir** na documentação da versão instalada do Traefik: nomes de rótulos, *timeouts* e limite de corpo (INF-03). Este esqueleto é **ponto de partida**, não fonte de verdade: o `docker-compose.yml` do piloto prevalece onde divergir (§0.1). A diretiva `deploy.replicas` depende de como o Compose é executado (confirmar na documentação); se não for aplicada, declarar duas instâncias do serviço.

### 18.9 Glossário de siglas de ID usadas neste documento

`RF` requisito funcional · `RN` regra de negócio · `RNF` requisito não funcional · `SEG` segurança · `INF` infraestrutura · `OP` operação · `ADR` decisão de arquitetura · `D` decisão aberta · `G` lacuna do piloto · `T-*` teste · `[PILOTO]` `[FRONT]` `[NOVO]` origem da regra (§0.2).

---

*Fim do documento.* Em caso de dúvida durante a implementação: **parar, registrar em `docs/SUPOSICOES.md` e perguntar**, em vez de inventar regra de negócio.
