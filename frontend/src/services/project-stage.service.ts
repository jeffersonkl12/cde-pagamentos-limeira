/** What one stage of a project shows: decision or deliveries, model, documents, sheets and notes. */
import { PHASE_INFO, PHASE_KIND, type Phase } from '@constants/phase.constants'
import {
  DISCIPLINE_NAME,
  DOCUMENT_CATEGORY_LABEL,
  NOTE_KIND_LABEL,
  PUBLIC_REFERENCES,
  STAGES,
} from '@constants/stage.constants'
import type {
  ApiDocument,
  ApiNote,
  ApiPhaseDetail,
  ApiRevision,
  ApiSheetSet,
  ApprovalBox,
  ApprovalStep,
  DocumentBlock,
  DocumentLine,
  ModelView,
  ModelViewer,
  NoteView,
  ProjectBundle,
  ProjectViewer,
  SheetSetView,
  StageContent,
  StageKey,
} from '@typings/project-view.types'
import { describeDeadline, formatDate, formatDateTime } from '@utils/date.utils'
import { countLabel } from '@utils/format.utils'
import { buildStageItems, decides } from './project-overview.service'
import {
  buildModelPublishing,
  buildNewDocument,
  buildSheetAction,
  coordinates,
  isActive,
  planDisciplines,
  setRevision,
  sheetRevision,
} from './project-publishing.service'
import { fileUrl, setZipUrl } from './project-view.service'

/** Answer time of Limeira to notes, in business days. */
const ANSWER_DAYS = { model: 2, sheets: 5 }

/** The model a stage shows, when it has one. */
export function modelContainer(stage: StageKey) {
  return stage === 'complementary' ? undefined : CONTAINERS[stage]
}

/** Revisions of the conceptual and the basic stages share one model container. */
const CONTAINERS: Partial<Record<Phase, { code: string; title: string; phases: Phase[] }>> = {
  preliminary: {
    code: 'LIM-IE-ZZ-M3-CRD-0002',
    title: 'Modelo do terreno e das entradas das concessionárias',
    phases: ['preliminary'],
  },
  conceptual: {
    code: 'LIM-ZZ-ZZ-M3-CRD-0001',
    title: 'Modelo do empreendimento',
    phases: ['conceptual', 'basic'],
  },
  basic: {
    code: 'LIM-ZZ-ZZ-M3-CRD-0001',
    title: 'Modelo do empreendimento',
    phases: ['conceptual', 'basic'],
  },
}

function phaseOf(bundle: ProjectBundle, stage: StageKey): ApiPhaseDetail | null {
  return bundle.phases.find((phase) => phase.phase === stage) ?? null
}

function stageName(stage: StageKey): string {
  return STAGES.find((item) => item.key === stage)?.name ?? ''
}

function history(bundle: ProjectBundle, phase: Phase): ApiRevision[] {
  const phases = CONTAINERS[phase]?.phases ?? []
  return phases.flatMap(
    (item) => bundle.phases.find((detail) => detail.phase === item)?.revisions ?? [],
  )
}

function revisionState(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  detail: ApiPhaseDetail,
  revision: ApiRevision,
): { stateText: string; isArchived: boolean } {
  const all = history(bundle, detail.phase)
  // By identity: two stages of the same model both have a P01.
  const later = all.slice(all.indexOf(revision) + 1)
  if (revision.state === 'published') {
    const isArchived = later.some((item) => item.state === 'published')
    return { stateText: isArchived ? 'arquivada' : 'publicada', isArchived }
  }
  if (later.length > 0) return { stateText: 'arquivada', isArchived: true }
  if (detail.status === 'adjustments_requested') {
    return { stateText: 'ajustes solicitados', isArchived: false }
  }
  const audience = viewer.isTeam ? 'para aprovação do cliente' : 'para sua aprovação'
  return { stateText: audience, isArchived: false }
}

export function buildModelView(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
  selectedCode: string | null,
): ModelView | null {
  const detail = phaseOf(bundle, stage)
  const container = detail ? CONTAINERS[detail.phase] : undefined
  if (!detail || !container) return null

  const selected =
    detail.revisions.find((revision) => revision.code === selectedCode) ??
    detail.revisions.at(-1) ??
    null
  const state = selected ? revisionState(bundle, viewer, detail, selected) : null
  let info = ''
  if (selected && state) {
    const origin = selected.originCode ? ` · aprovada a partir da ${selected.originCode}` : ''
    info =
      selected.state === 'published'
        ? `Revisão ${selected.code} · ${state.stateText} em ${formatDate(selected.sharedOn)}${origin}`
        : `Revisão ${selected.code} · ${state.stateText} · compartilhada em ${formatDate(selected.sharedOn)}`
  }

  return {
    title: container.title,
    code: `${bundle.project.id}-${container.code}`,
    revisions: detail.revisions.map((revision) => ({
      code: revision.code,
      isPublished: revision.state === 'published',
      ...revisionState(bundle, viewer, detail, revision),
    })),
    selected: selected?.code ?? null,
    info,
    downloads: (selected?.files ?? []).map((file) => ({
      label: file.discipline
        ? `IFC ${DISCIPLINE_NAME[file.discipline] ?? file.discipline}`
        : `Baixar IFC · ${selected?.code}`,
      href: fileUrl(file.fileId),
    })),
    emptyText: viewer.isTeam
      ? 'Nenhuma revisão compartilhada ainda.'
      : 'Assim que a Limeira compartilhar a primeira revisão, ela aparece aqui. O aviso chega pelo sininho.',
    publishing: buildModelPublishing(bundle, viewer, detail),
    viewer: selected ? buildModelViewer(bundle, viewer, stage, selected) : null,
  }
}

function buildModelViewer(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
  revision: ApiRevision,
): ModelViewer | null {
  if (revision.files.length === 0) return null
  const notes = bundle.notes.filter((note) => note.phase === stage && !note.sheetCode)
  const disciplines = revision.files.flatMap((file) =>
    file.discipline ? [DISCIPLINE_NAME[file.discipline] ?? file.discipline] : [],
  )
  return {
    phase: stage,
    revision: revision.code,
    title: `${stageName(stage)} · revisão ${revision.code}`,
    disciplines: disciplines.join(' · ') || (modelContainer(stage)?.title ?? ''),
    thumbnail: revision.thumbnailFileId ? fileUrl(revision.thumbnailFileId, true) : null,
    needsThumbnail: !revision.thumbnailFileId && isActive(bundle) && coordinates(bundle, viewer),
    noteCount: notes.length,
    yourTurnCount: notes.filter((note) => note.actions.yourTurn).length,
  }
}

function revisionLabel(rev: number): string {
  return `rev. ${String(rev).padStart(2, '0')}`
}

function reviewText(document: ApiDocument, viewer: ProjectViewer): string {
  if (document.review === 'pending') {
    const until = document.reviewDueOn ? ` até ${formatDate(document.reviewDueOn)}` : ''
    return `Aguardando aprovação da Limeira${until}`
  }
  if (document.review === 'returned') {
    const who = viewer.isTeam ? 'Nova versão pedida ao cliente' : 'A Limeira pediu uma nova versão'
    return document.returnReason ? `${who}: “${document.returnReason}”` : who
  }
  return document.review === 'approved' ? 'Aprovado pela Limeira' : ''
}

function fileLinks(document: ApiDocument) {
  return document.files.map((file) => ({ label: file.name, href: fileUrl(file.id) }))
}

function uploadLabel(document: ApiDocument, manages: boolean): string {
  if (!manages || document.side !== 'limeira') return ''
  return document.pending ? 'Subir' : 'Nova revisão'
}

/** One line per code: the latest revision, with the earlier ones behind it. */
function documentLines(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  documents: ApiDocument[],
): DocumentLine[] {
  const byCode = new Map<string, ApiDocument[]>()
  for (const document of documents) {
    byCode.set(document.code, [...(byCode.get(document.code) ?? []), document])
  }
  const manages = isActive(bundle) && coordinates(bundle, viewer)
  const prefix = `${bundle.project.id}-`
  return [...byCode.values()].flatMap((revisions) => {
    const sorted = [...revisions].sort((a, b) => a.rev - b.rev)
    const latest = sorted.at(-1)
    if (!latest) return []
    const author = latest.author
      ? [latest.author.name, latest.author.registration].filter(Boolean).join(' · ')
      : null
    const delivered = [
      revisionLabel(latest.rev),
      latest.deliveredOn ? formatDate(latest.deliveredOn) : null,
      author,
    ].filter(Boolean)
    const waitingFor = latest.side === 'limeira' ? 'da Limeira' : 'do cliente'
    return {
      code: latest.code,
      // Limeira's codes come with the project number; the client's (REQ-nn) do not.
      fullCode: latest.code.startsWith(prefix) ? latest.code : `${prefix}${latest.code}`,
      name: latest.name,
      meta: latest.pending ? `Aguardando o envio ${waitingFor}` : delivered.join(' · '),
      status: reviewText(latest, viewer),
      isPending: latest.pending,
      files: fileLinks(latest),
      history: sorted
        .slice(0, -1)
        .reverse()
        .map((item) => ({ label: revisionLabel(item.rev), files: fileLinks(item) })),
      canResend:
        isActive(bundle) &&
        !viewer.isTeam &&
        decides(bundle, viewer) &&
        latest.side === 'client' &&
        latest.review === 'returned',
      canConfer: manages && latest.review === 'pending',
      uploadLabel: uploadLabel(latest, manages),
    }
  })
}

function preliminaryBlocks(bundle: ProjectBundle, viewer: ProjectViewer): DocumentBlock[] {
  const documents = bundle.documents.filter((item) => item.group === 'preliminary')
  const fromSide = (side: ApiDocument['side']) =>
    documentLines(
      bundle,
      viewer,
      documents.filter((item) => item.side === side),
    )
  const canSend = isActive(bundle) && !viewer.isTeam && decides(bundle, viewer)
  const fromClient: DocumentBlock = {
    title: viewer.isTeam ? 'Fornecidos pelo cliente' : 'Fornecidos pela sua empresa',
    emptyText:
      'Envie aqui os arquivos que a Limeira pedir: levantamento topográfico, sondagens, projetos existentes.',
    lines: fromSide('client'),
    canSend,
  }
  const fromLimeira: DocumentBlock = {
    title: 'Documentos da Limeira',
    emptyText: 'Nenhum documento ainda.',
    lines: fromSide('limeira'),
    canSend: false,
  }
  return fromClient.lines.length > 0 || canSend ? [fromLimeira, fromClient] : [fromLimeira]
}

function complementaryBlocks(bundle: ProjectBundle, viewer: ProjectViewer): DocumentBlock[] {
  const documents = bundle.documents.filter((item) => item.group === 'complementary')
  const blocks = Object.entries(DOCUMENT_CATEGORY_LABEL).map(([category, title]) => ({
    title,
    emptyText: '',
    canSend: false,
    lines: documentLines(
      bundle,
      viewer,
      documents.filter((item) => item.category === category),
    ),
  }))
  const filled = blocks.filter((block) => block.lines.length > 0)
  if (filled.length > 0) return filled
  const emptyText = 'Nenhum documento complementar ainda. Eles são publicados ao longo das etapas.'
  return [{ title: '', emptyText, lines: [], canSend: false }]
}

export function buildDocumentBlocks(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
): DocumentBlock[] {
  if (stage === 'preliminary') return preliminaryBlocks(bundle, viewer)
  if (stage === 'complementary') return complementaryBlocks(bundle, viewer)
  return []
}

function setsOf(bundle: ProjectBundle, discipline: string): ApiSheetSet[] {
  const sets = phaseOf(bundle, 'executive')?.sets ?? []
  return sets.filter((set) => set.discipline === discipline).sort((a, b) => a.rev - b.rev)
}

export function buildSheetSets(bundle: ProjectBundle, viewer: ProjectViewer): SheetSetView[] {
  return planDisciplines(bundle).map((discipline) => {
    const sets = setsOf(bundle, discipline)
    const latest = sets.at(-1)
    const name = DISCIPLINE_NAME[discipline] ?? discipline
    if (!latest) {
      return {
        discipline,
        name,
        meta: viewer.isTeam ? 'Pranchas em andamento' : 'Pranchas em andamento na Limeira',
        declaration: '',
        zipHref: null,
        history: [],
        sheets: [],
        action: buildSheetAction(bundle, viewer, discipline, latest),
      }
    }
    const state = latest.state === 'A2' ? 'liberado para a obra (A2)' : 'para análise'
    const zip = (set: ApiSheetSet) => setZipUrl(bundle.project.id, discipline, setRevision(set))
    return {
      discipline,
      name,
      meta: [
        countLabel(latest.sheets.length, 'prancha', 'pranchas'),
        setRevision(latest),
        state,
        formatDate(latest.issuedOn),
        latest.responsibleName,
      ].join(' · '),
      declaration: latest.declaration
        ? // The api keeps who declared as an id; the same person signs the released set.
          `Para a obra (A2) a partir da ${sheetRevision(latest.rev - 1)} aprovada: ${latest.responsibleName} declarou em ${formatDate(latest.declaration.at)} que só o carimbo mudou.`
        : '',
      zipHref: zip(latest),
      history: sets
        .slice(0, -1)
        .reverse()
        .map((set) => ({
          label: `${setRevision(set)} · ${formatDate(set.issuedOn)}`,
          href: zip(set),
        })),
      sheets: latest.sheets.map((sheet) => ({
        code: `${bundle.project.id}-${sheet.code}`,
        title: sheet.title,
        href: sheet.fileId ? fileUrl(sheet.fileId, true) : null,
        notes: bundle.notes.filter(
          (note) => note.sheetCode === sheet.code && note.status !== 'closed',
        ).length,
      })),
      action: buildSheetAction(bundle, viewer, discipline, latest),
    }
  })
}

/** "nota" is feminine and "comentário" (on sheets) is masculine. */
export function noteStatus(note: ApiNote): string {
  const ending = note.phase === 'executive' ? 'o' : 'a'
  if (note.status === 'open') return `Abert${ending}`
  if (note.status === 'answered') return `Respondid${ending}`
  if (note.status === 'sent') return 'Para a próxima revisão'
  if (note.status === 'closed') return `Encerrad${ending}`
  const revision = note.addressedInRevision ? ` na ${note.addressedInRevision}` : ''
  return `Atendid${ending}${revision}`
}

/** What waits for the viewer first, what is closed last, newest first inside each. */
export function sortNotes(notes: ApiNote[]): ApiNote[] {
  const rank = (note: ApiNote) => {
    if (note.status === 'closed') return 2
    return note.actions.yourTurn ? 0 : 1
  }
  return [...notes].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))
}

export function buildNotes(bundle: ProjectBundle, stage: StageKey): NoteView[] {
  return sortNotes(bundle.notes.filter((note) => note.phase === stage)).map((note) => {
    const where = note.sheetCode
      ? `prancha ${note.sheetCode}${note.sheetTitle ? ` — ${note.sheetTitle}` : ''}`
      : note.revisionCode && `revisão ${note.revisionCode}`
    return {
      id: note.id,
      code: note.code,
      kind: NOTE_KIND_LABEL[note.kind],
      title: note.title,
      // A note written in the reader may have only a title, repeated as its text.
      body: note.body === note.title ? '' : note.body,
      status: noteStatus(note),
      meta: [note.authorName, formatDateTime(note.createdAt), where].filter(Boolean).join(' · '),
      deadline:
        note.deadline && note.status !== 'closed'
          ? `Prazo para resposta: ${formatDate(note.deadline)} (${describeDeadline(note.deadline)})`
          : '',
      isClosed: note.status === 'closed',
      isYourTurn: note.actions.yourTurn,
      replies: note.replies.map((reply) => ({
        key: reply.ord,
        author: reply.authorName,
        at: formatDateTime(reply.at),
        text: reply.text,
      })),
      canReply: note.actions.reply,
      canAddress: note.actions.address,
      canClose: note.actions.close,
      isOnModel: !note.sheetCode,
    }
  })
}

export function approvalObservations(bundle: ProjectBundle, stage: StageKey): string {
  const phase = bundle.project.phases.find((item) => item.phase === stage)
  if (!phase?.approvedAt || phase.responseAction !== 'approve') return ''
  return phase.responseNotes ?? ''
}

function deliveriesBox(bundle: ProjectBundle, detail: ApiPhaseDetail): ApprovalBox {
  const isModel = PHASE_INFO[detail.phase].kind !== PHASE_KIND.sheets
  const revision = detail.status === 'in_approval' ? detail.revisions.at(-1) : undefined
  const delivered = (label: string, isDone: boolean): ApprovalStep => ({
    label,
    isDone,
    tag: isDone ? 'Entregue' : 'Pendente',
  })

  let items: ApprovalStep[]
  if (isModel && revision) {
    items = [delivered(`Modelo — revisão ${revision.code}`, true)]
  } else if (isModel) {
    const label =
      detail.status === 'adjustments_requested'
        ? 'Nova revisão com os ajustes pedidos'
        : 'Revisão para aprovação'
    items = [delivered(label, false)]
  } else {
    items = planDisciplines(bundle).map((discipline) =>
      delivered(`Pranchas — ${DISCIPLINE_NAME[discipline]}`, setsOf(bundle, discipline).length > 0),
    )
  }

  const waiting = bundle.notes.filter(
    (note) => note.phase === detail.phase && (note.status === 'open' || note.status === 'sent'),
  ).length
  const noteWords = isModel
    ? ['nota aberta', 'notas abertas']
    : ['comentário aberto', 'comentários abertos']
  const done = items.filter((item) => item.isDone).length
  const alerts = waiting
    ? [
        {
          label: `${countLabel(waiting, noteWords[0] ?? '', noteWords[1] ?? '')} aguardando a Limeira`,
          isDone: false,
          tag: '',
        },
      ]
    : []

  return {
    kind: 'deliveries',
    phase: detail.phase,
    title: `Entregas — ${revision ? `revisão ${revision.code}` : stageName(detail.phase as StageKey)}`,
    side: `${done} de ${items.length} ${items.length === 1 ? 'entregue' : 'entregues'}`,
    deadline: '',
    steps: [...items, ...alerts],
    text: detail.adjustments ? [`Ajustes pedidos: ${detail.adjustments.notes}`] : [],
    canDecide: false,
    blockedReason: '',
    approveLabel: '',
    openNotes: waiting,
  }
}

/** C keeps the number of the revision it comes from (P02 goes out as C02). */
function publishedCode(code: string): string {
  return `C${code.slice(1)}`
}

function approvalOutcome(detail: ApiPhaseDetail, code?: string): string {
  if (detail.phase === 'executive') return 'Ao aprovar, as pranchas são liberadas para a obra (A2).'
  if (!code) return ''
  const frozen =
    detail.phase === 'basic'
      ? ', a planilha de quantitativos é publicada e o modelo fica congelado para o Projeto executivo'
      : ''
  return `Ao aprovar, a revisão ${code} é publicada como ${publishedCode(code)}${frozen}.`
}

function followerText(bundle: ProjectBundle): string {
  const coordinator = bundle.project.coordClient?.name
  return coordinator
    ? `Você acompanha este projeto. Notas, aprovações e pedidos de ajustes ficam com ${coordinator}, coordenador do projeto.`
    : 'Este projeto ainda não tem coordenador. Até o Master da empresa indicar alguém, ninguém faz notas nem aprova.'
}

function stageTarget(detail: ApiPhaseDetail): { code?: string; name: string } {
  const revision = detail.phase === 'executive' ? undefined : detail.revisions.at(-1)
  if (revision) return { code: revision.code, name: `revisão ${revision.code}` }
  return { name: stageName(detail.phase as StageKey) }
}

function emptyBox(detail: ApiPhaseDetail, target: string) {
  return {
    phase: detail.phase,
    deadline: '',
    steps: [],
    canDecide: false,
    blockedReason: '',
    approveLabel: `Aprovar ${target}`,
    openNotes: detail.blockingNotes,
  }
}

function sentBox(detail: ApiPhaseDetail): ApprovalBox | null {
  if (!detail.adjustments) return null
  const target = stageTarget(detail).name
  return {
    ...emptyBox(detail, target),
    kind: 'sent',
    title: `Ajustes solicitados em ${formatDate(detail.adjustments.at)}`,
    side: 'Com a Limeira',
    text: [
      `A coordenação recebeu o seu pedido para a ${target} e vai enviar uma nova revisão.`,
      `Observações: ${detail.adjustments.notes}`,
    ],
  }
}

/** The single step of the client's checklist: no note left waiting. */
function noteStep(detail: ApiPhaseDetail): ApprovalStep {
  const count = detail.blockingNotes
  const isSheets = detail.phase === 'executive'
  const pending = isSheets
    ? countLabel(count, 'comentário pendente', 'comentários pendentes')
    : countLabel(count, 'nota pendente', 'notas pendentes')
  const none = isSheets
    ? 'Nenhum comentário pendente nas pranchas'
    : 'Nenhuma nota pendente nesta etapa'
  return { label: count > 0 ? pending : none, isDone: count === 0, tag: '' }
}

function approvalDeadline(detail: ApiPhaseDetail, canDecide: boolean): string {
  const due = detail.approvalDueOn
  if (!due) return ''
  const label = canDecide ? 'Seu prazo' : 'Prazo'
  return `${label} para aprovar: ${formatDate(due)} (${describeDeadline(due)})`
}

function approvalRequestBox(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  detail: ApiPhaseDetail,
): ApprovalBox {
  const target = stageTarget(detail)
  const canDecide = isActive(bundle) && decides(bundle, viewer)
  const answerDays = detail.phase === 'executive' ? ANSWER_DAYS.sheets : ANSWER_DAYS.model
  const isBlocked = detail.blockingNotes > 0
  return {
    ...emptyBox(detail, target.name),
    kind: 'approval',
    title: `Aprovação — ${target.name}`,
    side: isBlocked ? 'Com pendências' : 'Pronta para aprovar',
    deadline: approvalDeadline(detail, canDecide),
    steps: [noteStep(detail)],
    text: [
      `Dúvidas e notas: a Limeira responde em até ${answerDays} dias úteis.`,
      approvalOutcome(detail, target.code),
      canDecide ? '' : followerText(bundle),
    ].filter(Boolean),
    canDecide,
    blockedReason: isBlocked
      ? 'Para aprovar, envie as notas em “Solicitar ajustes” ou encerre-as.'
      : '',
  }
}

function clientBox(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  detail: ApiPhaseDetail,
): ApprovalBox | null {
  if (detail.status === 'adjustments_requested') return sentBox(detail)
  if (detail.status !== 'in_approval') return null
  return approvalRequestBox(bundle, viewer, detail)
}

/** The client sees the decision; Limeira sees what it still has to deliver. */
export function buildApprovalBox(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
): ApprovalBox | null {
  const detail = phaseOf(bundle, stage)
  // The preliminary study only gathers existing data: the client does not decide on it.
  if (!detail || detail.phase === 'preliminary') return null
  if (detail.status === 'approved' || detail.status === 'unavailable') return null
  return viewer.isTeam ? deliveriesBox(bundle, detail) : clientBox(bundle, viewer, detail)
}

function stageRemarks(bundle: ProjectBundle, stage: StageKey): string[] {
  const detail = phaseOf(bundle, stage)
  if (detail?.status !== 'approved') return []
  const remarks: string[] = []
  const container = CONTAINERS[detail.phase]
  const isUnpublished =
    detail.phase !== 'preliminary' && !detail.revisions.some((item) => item.state === 'published')
  const approved = detail.revisions.at(-1)
  if (container && isUnpublished && detail.approvedAt && approved) {
    remarks.push(
      `Aprovada em ${formatDate(detail.approvedAt)}. A Limeira publica a revisão ${publishedCode(approved.code)} e o aviso chega pelo sininho.`,
    )
  }
  const observations = approvalObservations(bundle, stage)
  if (observations) remarks.push(`Observações da aprovação: ${observations}`)
  return remarks
}

/** Whether the person may open a note or comment in this stage. */
export function canWriteNotes(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
): boolean {
  const detail = phaseOf(bundle, stage)
  if (!detail || detail.phase === 'preliminary' || !isActive(bundle)) return false
  if (detail.status === 'approved' || detail.status === 'unavailable') return false
  if (!viewer.isTeam) return decides(bundle, viewer)
  return coordinates(bundle, viewer)
}

export function buildStageContent(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  stage: StageKey,
  revision: string | null,
): StageContent {
  const info = STAGES.find((item) => item.key === stage)
  const item = buildStageItems(bundle, viewer).find((candidate) => candidate.key === stage)
  const hasNotes = stage === 'conceptual' || stage === 'basic' || stage === 'executive'
  return {
    key: stage,
    name: info?.name ?? '',
    eyebrow: info?.eyebrow ?? '',
    description: info?.description ?? '',
    chip:
      item && (item.tone === 'done' || item.tone === 'waiting')
        ? { label: item.situation, isDone: item.tone === 'done' }
        : null,
    remarks: stageRemarks(bundle, stage),
    approval: buildApprovalBox(bundle, viewer, stage),
    model: buildModelView(bundle, viewer, stage, revision),
    documents: buildDocumentBlocks(bundle, viewer, stage),
    newDocument:
      stage === 'preliminary' || stage === 'complementary'
        ? buildNewDocument(bundle, viewer, stage)
        : null,
    references: stage === 'preliminary' ? PUBLIC_REFERENCES : [],
    sheets: stage === 'executive' ? buildSheetSets(bundle, viewer) : [],
    notes: hasNotes ? buildNotes(bundle, stage) : null,
    canWriteNotes: canWriteNotes(bundle, viewer, stage),
  }
}
