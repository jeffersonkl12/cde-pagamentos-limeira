# GLOSSARY — Portuguese business terms and their English identifiers

The specification (`docs/spec/ESPECIFICACAO-TECNICA-BACKEND.md`) is written in pt-BR. Code, database, API and environment variables use **English** (ADR 0001). This file is the bridge.

## How to use it

- Before using a domain word in code, find it here. If it is missing, **add it in the same change** (term, identifier, meaning) before using it.
- The identifiers below are **proposals** made from the spec. Confirm each one when the first module that uses it is implemented, and fix it here if the user prefers another name. After that, do not rename silently.
- Codes that are standard or brand names stay as they are and are not translated: `S1`..`S4`, `A1`..`A3`, `PUB`, `AR` (suitability states), `ARQ`/`EST`/`HID`/`ELE` (discipline codes), `Lite`/`Full`/`Ultra` (plans), `IFC`, `BCF`, `ISO 19650`.

## Naming conventions

| Where | Convention |
| --- | --- |
| TypeScript identifiers | Per `api/docs/RULER.md` (`camelCase`, `PascalCase`, `UPPER_SNAKE_CASE`) |
| Database tables and columns | `snake_case`, tables in the plural (`proposals`, `installments`) |
| API paths | English, plural resources, verbs for domain commands (`POST /proposals/{id}/approve`) |
| Environment variables | English `UPPER_SNAKE_CASE` (`DOMAIN`, not `DOMINIO`) |
| JSON field casing | `camelCase` (decided, ADR 0002). Database columns stay `snake_case` |

## Actors and roles

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Limeira (lado/ambiente) | `limeira` | The company's own users. Value of `side` |
| Cliente (lado/ambiente) | `client` | The customer company's users. Value of `side` |
| Cliente (empresa) | `client` (entity `Client`) | A customer company (CNPJ) |
| Pessoa / usuário | `user` | A person with an account |
| Master | `master` | Full power on its own side |
| Gerência | `manager` | Follows all projects without commenting or approving; no amounts |
| Equipe | `staff` | Works only on assigned projects |
| Financeiro | `finance` | Client-side role: payment milestones and receipts |
| Coordenador (da Limeira) | `coordinator` | Limeira `staff` or `master` who coordinates a project |
| Coordenador do projeto (cliente) | `client_coordinator` (project role `coord`) | The one client person who writes notes and approves stages |
| Papel no projeto `coord` / `ver` | `coordinator` / `viewer` | Per-project role |
| Projetista | `designer` | Limeira architect/engineer who signs documents; has no account |

## Commercial and contracting

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Pedido (de proposta) | `proposal_request` | Client's request for a proposal |
| Anexo do pedido | `request_attachment` | A file sent with a proposal request |
| Proposta | `proposal` | Commercial proposal |
| Obra | `worksite` | The construction the proposal and project are about |
| Plano | `plan` | `Lite`, `Full` or `Ultra`; sets price per m² and disciplines |
| Disciplina | `discipline` | `ARQ`, `EST`, `HID`, `ELE` |
| Revisão da proposta (`R01`) | `proposal_revision` | |
| Renovação (de validade) | `renewal` | Extending an expired proposal |
| Contrato | `contract` | |
| Signatário / assinatura | `signatory` / `signature` | |
| Parcela | `installment` | One of the 3 payments (40/30/30) |
| Cobrança | `charge` | Billing issued for an installment |
| Comprovante | `payment_receipt` | Proof of payment sent by the client |
| Valor (em centavos) | `amount_cents` | Money is always an integer in cents |

## Projects and delivery

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Projeto | `project` | |
| Etapa / fase | `stage` | `preliminary`, `conceptual`, `basic`, `executive` (+ `final_delivery` in the schedule) |
| Preliminar / conceitual / básico / executivo | `preliminary` / `conceptual` / `basic` / `executive` | Stage values |
| Entrega final | `final_delivery` | |
| Complementares | `supplementary` | Documents outside the stage sequence |
| Cronograma | `schedule` | Planned × actual × forecast |
| Replanejamento | `replanning` | |
| Revisão do modelo (`P01`/`C01`) | `model_revision` | `P` shared, `C` published |
| Aprovação | `approval` | Irreversible |
| Conjunto de pranchas | `sheet_set` | |
| Prancha | `sheet` | A drawing sheet (PDF) |
| Documento | `document` | |
| Arquivo | `file` | Stored binary |
| Pasta (zip do projeto) | `project_archive` | Generated zip |
| Arquivamento | `archiving` | Automatic after 60 calendar days |

## Notes and workflow

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Nota | `note` | Annotation on the model (BCF) or comment on a sheet |
| `comentario` / `duvida` / `problema` | `comment` / `question` / `issue` | Note types |
| Vez | `turn` | Whose action is next: `client`, `limeira` or `none` |
| `aberta` / `respondida` / `enviada` / `atendida` / `encerrada` | `open` / `answered` / `sent` / `addressed` / `closed` | Note status |
| Dia útil (d.u.) | `business_day` | Monday to Friday (holidays: spec D-03) |
| Prazo | `deadline` | |

## Platform

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Evento | `event` | Append-only audit record |
| Aviso (sininho) | `notification` | In-portal notice |
| Convite | `invitation` | One-use link to set a password |
| Sessão | `session` | |
| Rotina | `job` | Scheduled task |
| Mudanças (feed) | `changes` | Cursor feed of changes |

## Identity and registers (confirmed in Phase 1)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Entrar / sair / esqueci a senha | `POST /auth/login`, `/auth/logout`, `/auth/forgot` | Sign in, sign out, start a password reset |
| Definir senha (por convite) | `POST /auth/password` | Creates or resets a password from an invitation token |
| Cookie de sessão `cde_sessao` | `cde_session` | `HttpOnly`, `SameSite=Lax`, `Secure` outside development |
| Equipe (cadastro da Limeira) | `staff` (`/staff`) | Limeira's own people |
| Pessoas do cliente | `people` (`/clients/{clientId}/people`, `/people/{id}`) | People of a client company |
| Projetistas | `designers` (`/designers`) | No account |
| Preferências de aviso (`avisos`) | `notificationPreferences` | `email`, `whats`, `pend`, `rev`, `resp` |
| Telefone (`tel`) | `phone` | |
| Registro profissional | `professionalRegistration` | CAU/CREA, printed next to the author's name |
| Adiciona pessoas (`adiciona_pessoas`) | `canAddPeople` | Flag that lets a manager add people (never a master, never the flag) |
| Razão social / nome fantasia | `legalName` / `tradeName` | |
| Domínio (do cliente) | `emailDomain` | |
| Desde | `since` | Calendar date the client was registered |
| Domínio gratuito | `free_email_domain` | Provider that cannot identify a company |
| Versão (`If-Match`) | `version` | Optimistic-locking counter of a register |

## Commercial (confirmed in Phase 2)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Pedido de proposta (`pedido`, `PED-`) | `proposalRequest` (`/proposal-requests`) | A client's request; immutable once sent |
| Fora de escopo | `outOfScope` | Limeira's answer when the request cannot become a proposal |
| Proposta (`PROP-`) | `proposal` (`/proposals`) | Offer with area and price per m² for each plan |
| Aberta / em revisão / aprovada / expirada | `open` / `revision` / `approved` / `expired` | Proposal status; `expired` is derived (`effectiveStatus`), never stored |
| Revisão (R01, R02…) | `revision` | Next version of a proposal |
| Pedir ajustes | `request-adjustments` | The client master asks for a new version |
| Renovar | `renew` | Gives an expired proposal a new validity (7, 15 or 30 days) |
| Não importunar | `doNotPester` | Turns off alerts about a proposal |
| Plano Lite / Full / Ultra | `plan` | Chosen at approval; sets the price per m² |
| Disciplinas ARQ/EST/HID/ELE | `disciplines` | Architecture, structure, hydraulic, electrical |
| Valor do contrato | `valueCents` | Integer cents, computed by the server |
| Contratação | `contracting` | Contract → signature → payment → start (stage is derived) |
| Contrato / versão | `contract` / `currentVersion` | One contract per proposal, sent in numbered versions |
| Signatários | `signatories` | People who must sign a version |
| Pedido de mudança | `changeRequest` | A change the client asked for in the contract |
| Parcela | `installment` | One of three (40/30/30) |
| Cobrança (`COB-`) | `charge` | Issued when an installment is released |
| Comprovante | `receipt` | Proof of payment, `sent` → `confirmed` or `returned` |
| Dias úteis (d.u.) | business days | Monday to Friday, counted from the next day |

## Projects (confirmed in Phase 3)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Coordenador (Limeira / cliente) | `coordLimeira` / `coordClient` | One per side per project; assignment role `coord`, the others are `ver` (viewer) |
| Iniciar projeto | `start-project` | Creates the project from a contracting at stage `start` |
| Cronograma materializado | `project_stages` | Five stages with planned (`startOn`/`endOn`) and real (`realStartOn`/`realEndOn`) dates |
| Previsto / previsão / atraso | `planned` / `forecast` / `delay` | The timeline row of each stage |
| Pausa | `paused` | Derived from an overdue charge; never stored |
| Registro do projeto | `project_log` | Append-only, written by the server |
| Fase em aprovação / ajustes solicitados | `in_approval` / `adjustments_requested` | Derived state of a phase (`unavailable`, `available`, `in_approval`, `adjustments_requested`, `approved`) |
| Pedir ajustes | `request-adjustments` | The client coordinator refuses the shared revision |
| Revisão P / publicar C | `revisions` / `publish-c` | P is shared for approval; C is the approved P published |
| S3 / A2 | `S3` / `A2` | Sheet set under analysis / released for the works |
| Ciência | `acknowledge` | The client records it knows the new delivery date |
| Responder / atender / encerrar | `replies` / `address` / `close` | Note commands |

## Files and documents (confirmed in Phase 4)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Arquivo | `file` | Stored content with SHA-256, size and scan status; `pending` until linked, then immutable |
| Quarentena | `quarantine` | A client upload waiting for the ClamAV verdict (`scan_status = pending`) |
| Documento | `document` | A deliverable with an ISO 19650 code and one or more file versions |
| Documentos preliminares / complementares | `preliminary` / `complementary` | Document groups; the preliminary group closes when the study is published |
| Conferir | `confer` | Limeira's review of a client document: `approved` or `returned` (2 business days) |
| Briefing | `briefing` | The first preliminary document, `...-BR-CRD-0001` |
| Prancha | `sheet` | A drawing sheet; its file name follows RN-DOC-05 |
| Conjunto (zip) | `set` | `GET /projects/{id}/set?disc=&rev=`: the sheets of one discipline and revision |
| Pasta do projeto (zip) | `folder` | `GET /projects/{id}/folder`: `01 Modelos`, `02 Pranchas`, `03 Documentos`, `04 Registro`, README and manifest |
| Entrega completa | `full_delivery_at` | Server-recorded date when every final file has been delivered |
| Download confirmado | `downloaded` | The browser confirmed size and SHA-256 of a whole download |

## Finance and conclusion (confirmed in Phase 5)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Marcos de pagamento | `milestones` | The installments seen as payment milestones: `contract_signed`, `basic_approved`, `executive_approved` |
| Situação da parcela | `status` | `planned`, `charged`, `overdue`, `receipt_sent`, `receipt_returned`, `paid` |
| Nova cobrança | `reissueCharge` | Replaces an overdue charge; the old one is kept, cancelled |
| Faixa de atraso | `aging` | Calendar days late: `1-7`, `8-30`, `31+` |
| Painel / relatório financeiro | `finance/milestones`, `finance/report` | Dashboard list and totals by status, ageing, month and company |


## Notifications, jobs and pendings (confirmed in Phase 6)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Fila de saída | `outbox` | Messages (e-mail, webhook) written in the same transaction as the change that caused them |
| Mensagem morta | `dead_at` | An outbox message that used its 20 attempts and waits for an operator |
| Sininho / aviso | `notices` | Company notices addressed by profile or person, with `notices_read` per person |
| Lembrete de aprovação | `approval_reminder_*` | `ahead` (2 business days before), `due`, `overdue` (every 3 business days) |
| Pendências | `pendings` | Whose turn it is on a project: `client` and `limeira` lists |
| Worker | `worker` | The container that runs the scheduled jobs and delivers the outbox |
| Adaptador de pagamento | `PaymentGateway` | Port with `manual` and `simulated` implementations (RN-CTR-11) |

## IFC on the server (confirmed in Phase 7)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Fragmentos (`.frag`) | `fragments` | The model converted from IFC, which the reader opens fast |
| Conversão | `model_conversions` | The queue of IFC files waiting to become `.frag` (`pending`, `running`, `done`, `failed`) |
| Conversor | `converter` | The container (profile `ifc`) that converts the IFC files |
| Miniatura | `thumbnail` | The picture of a revision, drawn by the reader and linked to it |
| Vista da nota | `view` | Camera, selected elements, layers, section plane and PDF anchor of a note |
| Origem da nota | `origin` | Author, date and file of the BCF a note was imported from |
| BCF | `bcf` | The exchange format of notes between modeling tools (`.bcfzip`, versions 2.1 and 3.0) |

## Hardening (confirmed in Phase 8)

| pt-BR (spec) | Identifier | Meaning |
| --- | --- | --- |
| Segundo fator (MFA) | `mfa` | The one-time code of an authenticator app (TOTP) asked after the password |
| Desafio | `challenge` | The short-lived token the api answers to a right password when a second factor is set up; it is exchanged for a session with a code |
| Código de recuperação | `recovery code` | One of ten single-use codes that replace the six digits when the device is lost |
| Período de carência | `grace period` | The days (`MFA_GRACE_DAYS`) a Limeira master or manager may sign in without a second factor |
| Sessão só de cadastro | `setup-only session` | A session that may only set the second factor up, for a mandatory person past the grace period |
| Métricas | `metrics` | The Prometheus figures read on the internal port `METRICS_PORT` |

## Portal screens (front end)

| pt-BR (UI) | Identifier | Meaning |
| --- | --- | --- |
| Início | `home` | The first screen: what the person has to do now, their projects and recent notices |
| Tarefa / "O que fazer agora" | `task` | One pending item shown on the home, built from the `pendings` of the api (`Task`) |
| Próximo passo | `next step` | The most urgent `task`, highlighted on the home |
| Trilha de etapas | `stage trail` | The five stages of a project drawn as a horizontal trail (done, current, locked) |
| Assistente de pedido | `request wizard` | The step-by-step form to ask for a proposal |
| Acompanhamento | `tracking` | Limeira screen that compares expected and delivered progress of every project |
| Modo de demonstração | `mock phase` | While the front end has no api: the services read an in-memory database in `services/mocks/` |
