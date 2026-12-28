# Mockup map: rebuilding the portal from the client's v39 prototype

Working document for rebuilding `frontend/` screen by screen.

- **Source of truth for UI and behaviour:** `teste-modelo-v39/area-do-cliente-39.html` (outside this repository). `area-interna-limeira-39.html` is the same file with `const AMBIENTE = "limeira"`.
- `L1234` = line number in that HTML file.
- Text in quotes is product copy and must be reproduced as is (pt-BR).
- `LIM` = Limeira team environment; `CLI` = client environment.
- **Gap** marks something the mockup does that the api or the current front may not cover. The list is consolidated in section 12.
- Written from the source of the HTML files: the mockup was not run and the CSS was only sampled. Check each screen side by side when building it.

## 1. Global

### 1.1 One app, two environments
- A single codebase; `TX(limeira, client)` switches copy and `LIM` switches permissions (L2197-2201). In our front the environment comes from the signed-in user (`GET /auth/me`).
- Document title: "Equipe Limeira — Limeira Engenharia" or "Área do Cliente — Limeira Engenharia".
- Data in the mockup is fictitious and lives in memory; nothing of `DATA` is copied to the front.

### 1.2 Brand and visual base (CSS, L32-1822)
- Tokens: `--bb #27272A`, `--ibis #F45720`, `--poppy #BD332D`, `--bg #F3F3F4`, `--muted #525254`, `--faint #6E6E70`, `--line #D4D4D4`, `--ibis-esc #D74D1C`.
- Radii: `--r 2px` (panels, images), `--rb 6px` (buttons, fields). Gradient `linear-gradient(225deg,#F45720,#BD332D)`.
- Font `Arimo, Arial`; body 16px/1.5. Fixed root size (no fluid scaling). Content width 1040px; 1280px on the board.
- Buttons: 44px min height, bold 15px; default white with `--line` border (hover: dark border); primary `--poppy` (hover `--bb`); disabled 45% opacity. One primary button per context.
- Focus ring 2px `--ibis`. Touch targets >= 44px. Respects reduced motion.

### 1.3 Shell (L1850-1969)
- Top bar: logo (links home), tag "Equipe Limeira" (LIM only), company name (CLI) or profile name (LIM), notification bell with counter, avatar menu.
- Greeting: "Bom dia|Boa tarde|Boa noite, {first name}." and a one-line summary ("N projetos em andamento (N pausado)"; finance profile: "N contratos em andamento · N propostas em aberto.") (L2745-2754).
- LIM only: client selector next to the greeting (all clients or one). Affects the board, not the bell nor the full panel (L2623-2631).
- Area navigation: "Projetos", "Propostas", "Clientes", "Acompanhamento" ("Acomp." on small screens), "Pessoas", and "Painel completo". Counters on Projetos and Propostas.
- Board cards: clients, people, payment milestones, proposals & contracting, proposals, projects, progress bars, S-curve. Visibility per profile is in section 9.
- Full-page views (replace the board, browser back returns): project, proposal request, proposal preparation, new client. In our front they become routes with the same look.
- Footer "© {year} Limeira Engenharia". Toast for feedback (4 s).

### 1.4 Dialogs
Proposal reader (iframe) · IFC reader (iframe, "Abrir em janela própria") · note image · decision (approve / request adjustments) · new note · PDF sheet viewer · my profile · before × after comparison · facade image · "Como ler os códigos" · "Ainda não é possível aprovar" · generic send dialog (`abreEnvio`).

### 1.5 Shared helpers
- Money: BRL with no decimals. Dates `dd/mm/aaaa`. Relative deadline: "venceu em X", "vence hoje", "vence amanhã", "vence em N dias" (L2529).
- "Whose turn" badge: "Sua vez" (CLI), "Vez da Limeira", "Vez da empresa"/"Vez do cliente", "Pausado" (L2420-2421).
- Overdue marker "!" (wine when the project is late, orange when on time).
- Person avatar/name opens a person card (photo, company, relation to the project) (L8213+).

## 2. Access (L1826-1847, L2714-2720)
- Split screen: brand panel (symbol watermark, logo linking to limeira.eng.br, "Seu projeto, *com clareza*, em cada etapa.", "Propostas, prazos e entregas em um só lugar.", footer "Projetos mais inteligentes, para construções mais eficientes") and form "Acessar": "E-mail" (placeholder "nome@empresa.com.br"), "Senha", primary "Entrar".
- "Esqueceu a senha? Fale com a gente" (mailto `contato@limeira.eng.br`).
- "Demonstração: clique em Entrar." and the "Demonstração" badge are demo-only and are not reproduced.
- API: `POST /auth/login`, `/auth/logout`, `GET /auth/me`, `/auth/password`, `/auth/forgot`, `/auth/mfa/*`.
- **Decision needed:** the mockup has no second factor, password-definition nor forgot-password screen. The api has all three and the current front implements them. Proposal: keep them, drawn in the same split layout.

## 3. Roles and permissions (L2582-2701)

| Mockup profile | API role |
| --- | --- |
| CLI `master` / `gerencia` / `financeiro` / `equipe` | people `master` / `manager` / `finance` / `staff` |
| LIM `master` / `gerencia` ("Gerente") / `equipe` ("Coordenador da Limeira") | staff `master` / `manager` / `staff` |
| LIM `projetista` (signs documents, no access) | `designers` |

- Project role: `coord` (exactly one client coordinator per project) or `ver`.
- Client master sees every project and decides only where coordinator; manager sees every project read-only and no values; finance sees no project, only proposals and milestones; staff sees only released projects.
- See proposals and values: master, finance. Approve proposal and sign contract: client master only.
- Approve a phase, ask adjustments, create/close notes: project coordinator only. Upload IFC and BCF, answer notes on Limeira's side: project's Limeira coordinator (master may upload).
- Profile descriptions shown in the UI: L2668-2670.

## 4. Notifications (bell, L2792-2929)
- Two groups: tasks ("Sua vez Exigem sua atenção" / "Entregas pendentes") and "Atualizações e documentos". Counter = number of tasks. Opening marks informative items as read; tasks stay until solved. Empty: "Nenhuma notificação."
- Each item: marker or avatar, title, context line; clicking goes to the exact place.
- The list is **derived from state**, not stored. LIM sources: project deliveries (section 8), proposals to revise, requests to answer, contract to send/resend, signature expired, first installment overdue, project to start, author to reassign, approval observations, replanning.
- CLI sources: phase approvals, proposals awaiting approval, signature, first payment, contract reply/new version/cancellation, answered or addressed notes, returned files, payment not identified or due, replanning acknowledgement, cancelled project, final files to download, out-of-scope answer, project without coordinator (master), new documents (last 10 days), company notices (someone approved; installment released).
- API: `GET /notices*` only covers approval reminders (assumption S-50: the front derives the rest); `GET /projects/{id}/pendings` covers part, one project per call.
- **Gap G1:** no aggregated pendings across projects, and `pendings` omits publications and contract items (S-52). Deriving in the browser costs one request per project and type.

## 5. Proposals (board card, L2931-3009)
- Segments "Em aberto (n)" and "Histórico (n)", search box and filters. Proposal requests and out-of-scope answers are listed before the proposals.
- CLI master/finance: "Pedir nova proposta" / "Continuar pedido de proposta". A block message replaces the action when the company has an unpaid released installment on an archived project.
- Card: status line, title, "{area} m² · {location}", price line, actions.

| State | Status line | Actions (CLI) | Actions (LIM) |
| --- | --- | --- | --- |
| awaiting | "Aguardando sua aprovação · seu prazo: …" | "Ver proposta", "Aprovar ou solicitar ajustes" (finance: "Solicitar ajustes") | "Ver proposta", "Não importunar"/"Voltar a alertar" |
| in revision | "A Limeira envia a proposta revisada até …" | "Ver proposta atual" | "Preparar revisão"/"Continuar revisão" |
| approved, contracting | see section 6 | | |
| contracting cancelled | "Contratação cancelada em …" | "Ver proposta", "Contrato enviado" | same, plus reason and author |
| approved | "Aprovada em …" | "Acompanhar projeto" or "Contrato em preparação" | same |
| expired | "Expirada em …" | "Pedir nova proposta" | "Ver proposta", "Renovar validade" |

- Awaiting price line: "Plano recomendado {plan} · {total}" plus renewal, revision (`R01…`, with changes text) or request reference.
- Validity = issue date + validity days; total = area × price per m² of the plan.
- **Reader** (L3011-3024): full-screen iframe with title, deadline, "Solicitar ajustes", "Aprovar" (CLI, awaiting) and "↗" (new tab).
- **Decision dialog** (L3026-3145): box "Antes de decidir" (explains contract, signature, first installment), button "Ler proposta completa", plan radios `Lite`/`Full`/`Ultra` with descriptions and "RECOMENDADO", "Observações". Approving: plan required. Adjusting: text required. Toasts at L3106 and L3110 (contract within 1 business day; revision within 2).
- API: `GET /proposals`, `GET /proposals/{id}`, `POST …/approve {plan, notes}`, `…/request-adjustments {notes}`, `…/revisions`, `…/renew {days: 7|15|30}`, `PUT …/do-not-pester`, `…/page {fileId}`, `GET /rules`.
- **Gap G2:** the reader opens Limeira's interactive proposal template (v3.4), embedded in the mockup and fed with data through the URL hash (L2341-2357). The api only attaches a custom HTML file. The front (or api) has to serve that template, and our strict CSP forbids its inline scripts as they are.

## 6. Proposal requests and contracting

### 6.1 New proposal request (CLI full view "Nova proposta", L3157-3424)

- Seven steps with a progress list and a live side summary "Seu pedido" ("Enviado por {person} · {company}"). "Voltar" / "Continuar" (disabled until the step is valid) / "Enviar pedido". The draft is kept while the person leaves and returns.
- Entry points: "Pedir nova proposta", the empty projects state ("Pedir proposta"), and "Pedir nova proposta" on an expired proposal (prefills name, address and a note).

| # | Step | Fields | Required |
| --- | --- | --- | --- |
| 1 | "O empreendimento" | type tiles (7, L3164-3171), optional name | type |
| 2 | "Onde fica" | land status (`nosso`/`negoc`/`procura`); address + Google Maps search/link + map preview, or search region + chips with places already used | status; address >= 10 chars, or region |
| 3 | "Como vai ser" | market suggestion box, parking, basements and floors steppers, units/rooms/suites, bedrooms (residential), finish standard, amenities per type, special installations | parking, basements if underground, floors |
| 4 | "O terreno" | land area (or min/max range), existing building, its type and plan | area (or range, max >= min), building answer and type |
| 5 | "O que vamos fazer" | four disciplines (all preselected), objective | one discipline, objective |
| 6 | "Prazo e detalhes" | when to start, attachments (`.pdf .dwg .dxf .ifc .zip .jpg .jpeg .png .xlsx .docx .kmz`), free notes | none |
| 7 | "Revisão" | generated sentence, summary with "Alterar" per block, map | - |

- Option lists and exact copy: L3164-3197 and L3290-3300 (validation messages).
- Done screen "Pedido enviado": promise of a proposal in 2 business days, three-step timeline, "Voltar às propostas".
- API: `POST /proposal-requests {disciplines: ARQ|EST|HID|ELE[], answers}`; `answers` is free JSON, so the questionnaire fits (closes assumption S-18 once the keys are fixed in English).
- **Gap G3:** attachments have no field in the request. Files sent to `POST /files` and referenced only inside `answers` are not linked to it, so visibility (RN-VIS-08) is wrong for other people of the company.
- **Gap G4:** the neighbourhood reference table (`MERCADO`, L3204-3229) is sample data with no endpoint. Show it only if Limeira maintains real data.
- **Gap G5:** the embedded Google Maps iframe is blocked by the portal CSP (`nginx.conf`); needs a `frame-src` decision.
- **Status:** rebuilt in the portal; what differs from the prototype is in S-85 (`SUPOSICOES.md`).

### 6.2 Request cards and out of scope (L3904-3952)
- Card "Pedido em análise · a proposta chega até {date}" (CLI) / "Entrega pendente: preparar a proposta · prazo: …" (LIM), buttons "Ver pedido", "Fora do escopo", "Preparar proposta"/"Continuar proposta". Deadline = 2 business days.
- "Fora do escopo": dialog with a prefilled reply (`MSG_FORA`, L3909), min 20 chars → `POST /proposal-requests/{id}/out-of-scope {message}`. Answered requests show under "Histórico".

### 6.3 Proposal preparation and revision (LIM full view, L3425-3599)

- Single column with a sticky bar: plan, total, "Pré-visualizar", "Enviar ao cliente" / "Enviar revisão".
- Revision mode shows the client's adjustment request and the current values. "O que o cliente pediu" (collapsible) shows the request.
- Fields: "Nome na proposta", "Local", "Área de projeto" (suggestion: 60% of land × floors), recommended plan (suggested `Lite` when only architecture/structure, else `Full`), price per m² of the three plans (collapsed, default from the last proposal), weeks in the Full plan (default 9), start ("Logo após o aceite" or a date), validity 7/15/30 days (default 15), structural solution (concreto/aço/mista), message to the client (required on revision; suggested phrases), "Proposta interativa": Limeira template or own `.html`.
- Validation: name, area, three prices, date when chosen, change text on revision.
- API: `POST /proposals {clientId, requestId?, worksite, location, areaM2, validityDays?, defaultPlan?, pricePerM2Cents, content?, message?}`; `POST /proposals/{id}/revisions {changes, …}`; own page: `POST /files` then `POST /proposals/{id}/page`.
- Money is in cents in the api; the mockup works in whole BRL. Weeks, start and structural solution go inside `content`.
- Depends on **G2** for the preview and the client view.

### 6.4 Contracting (L3601-3902)

Flow: approved → contract sent → signed → first installment paid → project started. Track: "Proposta aprovada · Contrato assinado · {pct}% pagos · Projeto iniciado". Windows: signature 3 business days, project start 2 business days, contract dispatch 1 business day.

| Step | LIM actions | CLI actions | API |
| --- | --- | --- | --- |
| contract | "Enviar contrato" (PDF + signers among client masters; the sender signs by sending), "Cancelar contratação" | waits | `POST …/contract/send {fileId}` |
| signature | "Reenviar contrato" (new PDF, signatures restart), "Responder sem alterar", "Cancelar contratação" | "Assinar contrato" (checkbox "Li o contrato…"), "Pedir alteração" (>= 5 chars), "Ver contrato" | `…/contract/resend {reason, fileId?}`, `…/request-change {text}`, `…/signatories/{id}/confirm`, `…/contracting/cancel {reason}` |
| payment | "Nova cobrança" when overdue (due in 3 business days), "Cancelar contratação" | "Pagar 1ª parcela" (Pix copy-and-paste, QR, boleto line) | `…/installments/1/charge`, `…/receipts`, `…/mark-paid` |
| start | "Iniciar projeto": code (3-6 digits, unique), start date, weeks, Limeira coordinator, client coordinator, schedule preview | waits | `POST …/start-project {code, startOn, weeks, coordLimeiraId, coordClientId}` |

- "Ver contrato" summary: PDF link, proposal, installments, signatures, answered and pending change requests, previous versions, envelope, first installment (L3680-3692).
- Blocked state when the company has an open installment in an archived project (L3632).
- A signer who stops being master forces a resend.
- Status copy per situation: L3650-3664.
- Stage durations for the new schedule: weights 4, 6, 6, 8, 2 (L3696-3700), a rule the server must own.
- **Gap G6:** "Responder sem alterar" (answer a change request keeping the same PDF, spec `contrato/responder`) has no endpoint.
- **Gap G7:** in the mockup the client master signs inside the portal. In the api `confirm` is Limeira-only (`contract.manage`); without a signature provider (decision D-04/D-05) the client cannot sign.
- **Gap G8:** the api requires `reason` on resend and adds every active client master as signer; the mockup asks no reason and lets Limeira choose the signers.
- **Gap G9:** Pix/boleto are simulated in the mockup. The api charge carries `pix`/`boleto` only with a provider; in `manual` mode they are empty and payment is confirmed by receipt. "Simular pagamento (demonstração)" is not reproduced.

## 7. Registers

### 7.1 Client registration (LIM master, "Novo cliente" / "Editar cliente", L3954-4177)

- Fields: CNPJ (numeric or alphanumeric, check digits validated), legal name (looked up from the CNPJ, typed if the lookup fails, registration status shown when not "ATIVA"), trade name, city, e-mail domain (suggested from the master's e-mail; free providers refused; unique), master's name, e-mail (same domain, unused) and optional phone.
- Edit: CNPJ fixed, "Consultar a Receita de novo", change master (none / existing person / new person), remove master access; at least one master must remain.
- Messages: L3963, L4054-4075, L4157-4169.
- API: `POST /clients {cnpj, legalName, tradeName, city?, emailDomain}`, `PATCH /clients/{id}`, `POST /clients/{clientId}/people`, `PATCH /people/{id}`.
- **Gap G10:** `POST /clients` does not create the master; it is a second call, so a failure can leave a company without a master (the mockup does both in one step).
- **Gap G11:** the CNPJ lookup calls `brasilapi.com.br` from the browser (L3976), blocked by CSP (assumption S-79). Either a proxy endpoint in the api or a CSP exception.

## 8. Projects ("Seu empreendimento", L4186-6085)

### 8.1 Project frame
- Header (L5524-5561): schedule pill ("Em dia com o cronograma" / "Entrega reprogramada: +N dias"), project switcher, place · code · plan, both coordinators (click opens the person card), % ring, current stage, its delivery date, next stage, final delivery. Tabs "Empreendimento" and "Cronograma".
- Stage menu (L4658-4679, collapsible): "Estudo preliminar", "Projeto conceitual", "Projeto básico", "Projeto executivo", "Documentos complementares" (outside the sequence). Situations: locked (previous stage, or "Aguarda o pagamento da parcela N"), "Em desenvolvimento", "Para aprovação do cliente", "Em revisão", "Aprovada", "Concluída".
- Stage titles and descriptions: L4196-4206. "Como ler os códigos" dialog (ISO 19650 naming): L5268-5283.
- Document code `{project}-{originator}-{volume}-{level}-{type}-{discipline}-{number}`; revision and state are metadata; downloads are named `{code}_{rev}.ext`. States: S2, S3, S4 (P revisions), published C (A2 for sheets), AR archived, AJ adjustments requested.

### 8.2 Content per stage
| Stage | Content | LIM actions | CLI actions |
| --- | --- | --- | --- |
| Preliminary | Limeira documents, client files ("REQ-…"), list of public references (L4978-4987) | upload documents and IFC (publishes C directly), "Aprovar" / "Pedir nova versão" on client files (2 business days) | "Enviar arquivo", "Enviar nova versão" |
| Conceptual | model revisions, 4 facade images, floor layouts, lightbox (opening records the view) | "Subir IFC" per discipline or federated, "Publicar a C0N" | download IFC, view images |
| Basic | model, "Materiais e quantitativos" table + CSV, only with revision C | same as above; model frozen after approval | download IFC and CSV |
| Executive | sheets per discipline (colour of the discipline cover), revision history, "Abrir" per sheet | upload PDFs (name must match the code pattern), "Subir para a obra" (A2) with the mandatory declaration and same sheet codes | download set or sheet, comment on sheets |
| Complementary | documents grouped by 8 categories (L4211-4212) | "Subir documento" (S2 or C, author select, code) | download |

### 8.3 Approval box and Limeira deliveries box
- CLI (L5137-5199): "Aprovação — {revision}", step counter and checklist (all facades/layouts seen, documents or sheets downloaded, no pending notes), whose turn and deadline with the paused-clock text, "Solicitar ajustes (N)" and "Aprovar …" (`aria-disabled` with the reason underneath). Clicking the disabled button opens the "what is missing" dialog (L5201-5219). Without permission: "Você acompanha este projeto como …".
- After a request: "Ajustes solicitados em {date}" with the text and the notes sent.
- LIM (L5111-5136): "Entregas — …" list with "Entregue"/"Pendente" and open notes waiting for Limeira.
- "Aguardando você" box (L5389-5412): payment, stage approvals, client files asked again, notes to check or answer.

### 8.4 Notes (L5854-6083)
- Types: Comentário, Dúvida, Problema. Ids `{project}-{0001}`. Model notes carry view photo, camera, layers, IFC GUIDs and section; sheet comments are anchored on the PDF.
- Only the coordinators create notes; only on P revisions of an unapproved stage.
- A client note starts "aberta"; a Limeira note starts "respondida" (client's turn). Reply flips the turn. Limeira may "Atender na próxima revisão" (→ enviada); the next upload marks them "atendida"; each side closes its own notes.
- Actions per person: `acoesNota` (L6015-6027). The api must return them (RN-NOT-08). List grouped by turn, closed ones collapsed. Phones show the list; desktop keeps model notes inside the reader.
- "Comparar C × P" (same view in both revisions), BCF import (both) and export (LIM), "Baixar PDF comentado".

### 8.5 Schedule tab (L5563-5661)
- Progress bar, start, stages done, planned and forecast delivery, gantt "Planejado × realizado" (L5296-5369), S-curve (L5371-5383).
- The clock of one side stops while it waits for the other (L4411-4458). These rules must come from the api, not be recomputed in the browser.
- Replanning: the Limeira coordinator proposes new end dates and a reason; manager (else master) approves or refuses; the client sees it only after approval and registers "Estou ciente" when the final date changed.

### 8.6 Project log, final delivery, installments
- "Registro do projeto" (L5413-5521): filters Tudo/Limeira/Cliente, 15 newest, "Baixar log completo (.txt)".
- Final delivery panel (L4620-4641) and "Baixar a pasta do projeto"; archive after all downloads or after the deadline.
- Installments 2 and 3 (L4470-4511): LIM "Cobrar", "Confirmar recebimento", "Devolver comprovante" (reason), "Nova cobrança"; CLI "Enviar comprovante" (`.pdf .jpg .jpeg .png`).

### 8.7 API for this area
| Screen | Routes |
| --- | --- |
| project, schedule, log | `GET /projects`, `/projects/{id}`, `/schedule`, `/log`, `/pendings` |
| stages and models | `GET …/phases`, `POST …/models/{phase}/revisions`, `…/publish-c`, `…/phases/preliminary/publish`, `…/phases/{phase}/approve`, `…/request-adjustments` |
| sheets | `POST …/executive/sets`, `…/sets/{discipline}/publish-a2` |
| notes | `GET/POST …/notes`, `POST /notes/{id}/replies`, `/address`, `/close`, `GET/POST …/notes/bcf` |
| documents | `GET/POST …/documents`, `POST …/documents/{code}/files`, `/confer`, `GET …/set`, `/folder`, `POST …/downloads` |
| coordination | `PUT …/coordination/limeira`, `PUT/DELETE …/assignments/{userId}`, `POST …/cancel` |
| replanning | `GET/POST …/replannings`, `POST /replannings/{id}/decide`, `/acknowledge` |
| installments | `GET …/installments` and the `/proposals/{id}/installments/{n}/…` routes of 6.4 |

- **Gap G12:** "Solicitar ajustes" sends the checked notes, which become "enviada" (L3064, L3132). The api takes only the text, and only Limeira can mark a note (`/address`). The spec transition table also forbids the client side, so mockup and spec disagree: needs a decision.
- **Gap G13:** approval requires every facade/layout seen and every document downloaded. The api does not check it (`approvals.service.ts`), and "viewed items" is not tracked (assumption S-22).
- **Gap G14:** discipline authors. The mockup assigns an author per discipline and picks "Autor do documento" on upload; there is no assignment route, and a sheet set takes the uploader as author.
- **Gap G15:** facade and floor-layout images have no upload or listing route (a revision has `items` text and one thumbnail).
- **Gap G16:** the quantities table/CSV published with the C revision has no route.

## 9. Board, people and profile

### 9.1 Areas and cards per profile (L7833-7859, L8026-8073)
| Profile | Cards, in order (a pair in parentheses is half width on wide screens) |
| --- | --- |
| master | clients (LIM), (projects, proposals), (progress bars, S-curve), milestones, proposals & contracting (LIM), people |
| manager | clients (LIM), projects, (progress bars, S-curve), people |
| staff / Limeira coordinator | clients (LIM), projects, (progress bars, S-curve) |
| finance (CLI) | milestones, proposals |

- Areas: "Projetos" = projects; "Propostas" = proposals; "Clientes" = clients; "Acompanhamento" = progress bars, S-curve, milestones, contracting; "Pessoas" = people; "Painel completo" = everything. An area with no card for the profile is hidden.
- On entering, the board opens on the area with something to decide: projects, else proposals, else projects, else follow-up.
- Counters (L8030-8044). LIM: deliveries (projects); requests to prepare + proposals to revise + contracts to send + projects to start (proposals). CLI: approvals, decisions, notes, comments, missing coordinator and replanning acknowledgement (projects); proposals to approve, contracts to sign, installment to pay (proposals).
- LIM "Painel completo" always shows every client and replaces the selector with "Painel completo · todos os clientes".

### 9.2 Search and filters (L7591-7662)
- Projects, proposals and clients each have a search box (accent-insensitive, ignores `. - /`, every word must match), status chips with counts (disabled at zero) and "N de M … · Limpar filtros". Projects also filter by stage.
- Placeholders: L7592-7593. Chips per environment and profile: L7614-7620.

### 9.3 Cards
- **Projects** (carousel with snap, arrows and dots, L7777-7827): image of the current model or logo, name, current stage (or "Cancelado"/"Arquivado"/"Concluído — arquivos para baixar"), "Entrega final prevista|(reprogramada): date", pause line, and one action strip: LIM "Entregas pendentes: … Ver"; CLI "Sua vez: …" (`Aprovar`/`Decidir`/`Conferir`/`Ver`) or "Com {coordinator}: …". Order: what waits for the viewer, then total pending, then nearest deadline (L7465-7470).
- **Progress bars** (L7875-7924): per project, planned for today × done, delay line, tooltip, "Ver em tabela".
- **S-curve** (L7926-8021): one project or "Todos os projetos (consolidado)" (weighted by contracted area), planned, done, forecast, "hoje" marker, tooltip, monthly table. Percentage formula: L5374-5383 (stage weights = planned days).
- **Milestones** (L8075-8099): per project, the three installments (40/30/30) with value, situation and, for the LIM master, "Registrar cobrança"/"Confirmar recebimento"; CLI "Enviar comprovante". API: `GET /finance/milestones`, percentages in `GET /rules`.
- **Proposals & contracting** (LIM master, L8101-8135): four counters (requests, negotiating, contracting, Limeira's turn) and a table (work, step, value, turn, deadline, action), Limeira's turn first.
- **Clients** (L7691-7742): expandable list with summary indicators, the client master, totals, pending payment (master only), its projects and its requests/proposals; "Adicionar cliente" and "Editar cadastro e Master" (master).

### 9.4 Profile menu, profile and person card
- Menu (L8162-8188): avatar, name, e-mail, profile; "Meu perfil", "Sair". "Demonstração — ver como" and "Simular…" are demo-only.
- Profile dialog (L8296-8342): photo (change/remove, cropped to a square), name and profile read-only, e-mail locked ("Vinculado ao contrato…"), phone with SMS code, notices: "E-mail", "WhatsApp", "Suas pendências…", "Novas revisões…", "Respostas da Limeira…". API: `PATCH /me/preferences`; the five notice keys match.
- The mockup dialog has no second factor; the current front has one there. Keep it (section 2).
- Person card (L8213-8294): popover from any name or photo: large photo, name, company, tag ("Você", "Limeira", "Cliente", "Sua empresa"), project, roles with explanation, activity in the project. Closes with Esc, outside click or scroll. For the client, a designer is plain text.

### 9.5 People (client, L8527-8605)
- List: avatar, name, e-mail, access summary, "Convite pendente", profile chip, "Editar" (master).
- Editor inline: (new) name, company e-mail, optional phone; profile radios with descriptions; role per project (`Coordenador`/`Visualização`/`Sem acesso`) for staff and master; "Pode adicionar pessoas" for a manager; "Remover acesso", "Reenviar convite".
- Rules: only the company domain; only the master creates a master; the only master cannot change profile; one coordinator per project (the previous one becomes viewer, with a warning before saving).
- Warning listing projects without coordinator.
- API: `GET/POST /clients/{clientId}/people`, `PATCH /people/{id}`, `POST /users/{id}/invitation`, `PUT/DELETE /projects/{id}/assignments/{userId}`. One "Salvar" in the mockup is several calls.

### 9.6 Team (LIM, L8406-8526)
- Three blocks: staff (`@limeira.eng.br`; Master, Gerente, Coordenador), designers (training, CAU/CREA required, no access), and "Atribuições por projeto" (Limeira coordinator and one author per discipline, saved on change).
- Name and e-mail never change after registration; the only Limeira master cannot change profile; removing a coordinator moves the projects to the master who removed.
- API: `GET/POST/PATCH /staff`, `/designers`, `PUT /projects/{id}/coordination/limeira`.

## 10. Sheet viewer (PDF, L6085-6301) and annotated PDF (L6303-6475)
- Full-screen dialog: "{code} — {title}", "Revisão {rev} · {state} · {file}"; "Comentar"/"Cancelar", zoom (100% = real sheet size), "Baixar PDF", "Baixar PDF comentado".
- Side list "Comentários nesta prancha" (numbered, status, author, date, replies, link to the note list); numbered pins on the sheet coloured by status, tagged with the revision when made on another one.
- Comment: click = point, drag (> 8 px) = area, stored as page fractions, so it survives zoom and new revisions. Wheel zooms at the cursor, drag pans, keys `+ - 0`.
- Only the client coordinator comments, while the executive stage is not approved.
- Annotated PDF: marks drawn on the sheet, native PDF annotations and A4 summary pages; built in the browser.
- API: `GET /files/{id}`; notes with `sheetCode` and `view.anchor {page, x, y, width, height}`, which covers the mockup's mark.

## 11. IFC reader and models
- **Reader integration** (L7242-7449): dialog with iframe or own window; `postMessage` with `{cde:"leitor"}`. Our `reader/src/portal.ts` documents the same messages the mockup sends and receives, so the portal side has to be written and `reader/` should not need changes (read from the code header, not run).
- The portal delivers files (by `url`: `/api/v1/files/{id}?ver=1` or `/fragments`), user, note permission and notes; it receives new notes and note actions and applies the rules (in our case, the api does).
- **3D model card** (L7059-7102) and **model images** (L7104-7240): thumbnail of the revision and note photos produced by the reader in a hidden frame (`tarefa`). API: `POST …/revisions/{code}/thumbnail {fileId}`.
- **BCF** (L6927-7057): import dialog with preview (both sides), export (LIM). API: `GET/POST …/notes/bcf`.
- **IFC download** (L6575-6925): the mockup generates fake IFC from its own geometry; we download the uploaded files and reproduce nothing of the generator.

## 12. Gaps
"API" = new or changed route; "Decision" = needs the owner's answer before building.

| # | Gap | Where | Needs |
| --- | --- | --- | --- |
| G1 | No aggregated pendings; `pendings` omits publications and contract items | bell, counters, cards | API |
| G2 | Interactive proposal template v3.4 is embedded in the mockup; strict CSP forbids its inline scripts | proposal reader, preparation | Decision + front/API |
| G3 | Request attachments are not linked to the request | new request | done (`fileIds`, S-84) |
| G4 | Neighbourhood market table is sample data | new request | Decision |
| G5 | Google Maps preview blocked by CSP | new request | Decision (CSP) |
| G6 | "Responder sem alterar" has no route | contracting | API |
| G7 | The client cannot sign (`confirm` is Limeira-only) | contracting | Decision + API |
| G8 | Resend requires a reason; signers are not chosen | contracting | Decision |
| G9 | Pix/boleto empty without a payment provider | first installment | Decision |
| G10 | Done: `POST /clients` takes the first master | client registration | - |
| G11 | CNPJ lookup from the browser blocked by CSP | client registration | API or CSP decision |
| G12 | "Solicitar ajustes" cannot send notes; spec and mockup disagree | approval | Decision + API |
| G13 | "Everything viewed/downloaded" is not checked, and viewing is not recorded (reader, sheet, images) | approval, project log | Decision + API |
| G14 | Done in the api and on the team screen; the executive upload and the person card still to use it | executive upload, person card | Front |
| G15 | No routes for facade and floor-layout images | conceptual stage | API |
| G16 | No route for quantities table/CSV | basic stage | API |
| G17 | Boards need one `/schedule` call per project; client indicators and search run over full lists, while the api paginates | board | API (optional) |
| G18 | No profile photo | profile, avatars | API |
| G19 | Phone is saved without SMS confirmation | profile | Decision + API |
| G20 | No storage for the photo of a note view | note list, before × after | API |
| G21 | A manager who coordinates: the portal refuses the change, as the mockup; the api alone would move the projects to the master | team | - |
| G22 | The mockup lets a project stay without coordinator ("Sem acesso"); the portal keeps the api rule and only replaces (S-87) | people | Client |
| G23 | "At least one client master" is checked by the portal only | client edit, people | API (optional) |
| G24 | The front has no PDF library: viewer needs `pdfjs-dist`, annotated PDF needs `pdf-lib` | sheets | Decision (new packages) |

## 13. Front rules that affect an exact copy
| `frontend/docs/RULER.md` rule | Mockup | Proposal |
| --- | --- | --- |
| Fluid root font (up to 20px) | fixed 16px | done in the visual base |
| Tailwind and tokens only, no `<style>`, no `px` | plain CSS | translate the CSS into tokens and utilities, in `rem` |
| shadcn base components, typography components | native elements | restyle the base components and typography variants to the mockup |
| Strict CSP, no external hosts | Maps, BrasilAPI, inline template | see G2, G5, G11 |

## 14. Status per screen (compared side by side on 2026-12-28)

Both environments, prototype next to the portal running on a stand-in api with invented data, at 1280 wide.
"Sample data" = the screen reads `services/mocks/`, so it shows invented records even against the real api.

### Matches the prototype
| Screen | What is left |
| --- | --- |
| Login | - |
| Clients list | S-87 |
| New client, edit client and master | S-87; checked against the prototype source, not side by side |
| People (client) | S-87; checked against the prototype source, not side by side |
| Team (LIM "Pessoas") | S-87; only the top of the list side by side, editors and assignments against the source |
| Projects list | - |
| Proposals list (cards, tabs, filters) | contracting actions (below) |
| New proposal request | S-85 |
| Request view ("Ver pedido") | checked against the prototype source, not side by side |
| Approve / request adjustments dialog | checked against the prototype source, not side by side |
| Schedule tab | - |
| IFC reader | the portal side was built earlier; not re-checked here |

### Partial
| Screen | Missing or different |
| --- | --- |
| Shell (top bar, menu) | menu has "Pagamentos" and "Início" instead of "Acompanhamento" (client) and "Painel completo"; no client selector, no profile name next to the bell (LIM), no counters on the tabs; greeting summary differs |
| Inside a project | no "‹ Painel" breadcrumb and section anchors; no avatars or person card; "Aguardando você" rows are poorer; approval checklist, facades and floor layouts (G15) and BCF import/export are absent |
| Proposal reader | a short summary instead of the interactive proposal (G2) |
| Contract | "Ver contrato" opens the PDF; no summary dialog |

### Different screen
| Screen | Data | Prototype |
| --- | --- | --- |
| Follow-up ("Acompanhamento") | sample | grouped bars, S-curve, payment milestones, contracting table |
| Notifications | sample | "Sua vez" tasks and updates; the portal also has a page the prototype lacks |
| My profile | api | a dialog with photo, not a page |
| Prepare proposal | api | a full page with the client's request beside it, not a small dialog |

### Not built
- "Painel completo".
- Contracting actions: send, resend, sign, ask a change, cancel, first payment, start project.
- Sheet viewer with comments and the annotated PDF (section 10).
- Person card (section 9.4).
- Interactive proposal and its preview (G2).

### In the portal but not in the prototype
"Início", "Pagamentos" (the prototype shows milestones inside "Acompanhamento"), the notices page, and the second
factor, password and recovery screens (section 2).

### Not compared yet
Upload, new note and out-of-scope dialogs; replanning on Limeira's side; final delivery and archive; installments 2
and 3; the team's view inside a project (the stand-in data does not match the prototype's); phone width, except in
the new request.
