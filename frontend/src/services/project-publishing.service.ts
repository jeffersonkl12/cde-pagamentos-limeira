/** What Limeira may send and publish in a project, with the rules of the prototype and of the api. */
import { PHASE_INFO, PHASE_KIND } from '@constants/phase.constants'
import { DISCIPLINE_NAME, DOCUMENT_CATEGORY_LABEL } from '@constants/stage.constants'
import type {
  ApiDocument,
  ApiPhaseDetail,
  ApiSheetSet,
  ModelPublishing,
  NewDocument,
  ProjectBundle,
  ProjectViewer,
  ReleaseUpload,
  SheetAction,
  SheetNaming,
} from '@typings/project-view.types'
import { formatDate } from '@utils/date.utils'
import { ApiError } from './error.service'

const ALL_DISCIPLINES = ['ARQ', 'EST', 'HID', 'ELE']
const LITE_DISCIPLINES = ['ARQ', 'EST']
const REPORT_PREFIX = 'LIM-XX-XX-RL-CRD-'

export function planDisciplines(bundle: ProjectBundle): string[] {
  return bundle.project.plan === 'Lite' ? LITE_DISCIPLINES : ALL_DISCIPLINES
}

export function isActive(bundle: ProjectBundle): boolean {
  return !bundle.project.cancelled && !bundle.project.archived
}

/** The Master and the Limeira coordinator of the project send and publish. */
export function coordinates(bundle: ProjectBundle, viewer: ProjectViewer): boolean {
  return viewer.isTeam && (viewer.isMaster || bundle.project.coordLimeira.id === viewer.id)
}

export function sheetRevision(rev: number): string {
  return `P${String(rev).padStart(2, '0')}`
}

/**
 * The api stores a set released for the works as the revision after the approved
 * one; on paper it is C plus the number of the approved P.
 */
export function setRevision(set: Pick<ApiSheetSet, 'rev' | 'state'>): string {
  if (set.state === 'S3') return sheetRevision(set.rev)
  return `C${String(set.rev - 1).padStart(2, '0')}`
}

function exampleName(projectId: string, discipline: string, revision: string): string {
  return `${projectId}-LIM-XX-XX-DR-${discipline}-0001_${revision}.pdf`
}

function deadlineText(detail: ApiPhaseDetail): string {
  return detail.approvalDueOn ? ` (prazo ${formatDate(detail.approvalDueOn)})` : ''
}

/** What still keeps the preliminary study from being published, one item per document. */
function preliminaryBlockers(bundle: ProjectBundle): string[] {
  const latest = new Map<string, ApiDocument>()
  const documents = bundle.documents.filter((item) => item.group === 'preliminary')
  for (const document of [...documents].sort((a, b) => a.rev - b.rev)) {
    latest.set(document.code, document)
  }
  return [...latest.values()].flatMap((document) => {
    if (document.side === 'limeira') return document.pending ? [`subir ${document.name}`] : []
    if (document.review === 'pending') return [`aprovar ${document.name}`]
    if (document.review === 'returned') return [`receber a nova versão de ${document.name}`]
    return []
  })
}

function preliminaryPublishing(bundle: ProjectBundle, detail: ApiPhaseDetail): ModelPublishing {
  const blockers = preliminaryBlockers(bundle)
  const isDone = detail.status === 'approved'
  return {
    mode: isDone ? 'closed' : 'preliminary',
    phase: detail.phase,
    nextCode: '',
    hint: isDone
      ? 'Estudo preliminar publicado: a etapa está concluída.'
      : 'O Estudo preliminar não passa por aprovação do cliente: publicar encerra a etapa e abre o Estudo conceitual.',
    blockedReason: blockers.length
      ? `Antes de publicar o Estudo preliminar: ${blockers.join('; ')}.`
      : '',
    disciplines: [],
  }
}

/** The approved revision goes out as C with the same number and the same files. */
function approvedPublishing(detail: ApiPhaseDetail): ModelPublishing {
  const isPublished = detail.revisions.some((item) => item.state === 'published')
  const approved = detail.revisions.filter((item) => item.state === 'shared').at(-1)
  const closed: ModelPublishing = {
    mode: 'closed',
    phase: detail.phase,
    nextCode: '',
    hint: 'Etapa aprovada: esta etapa não recebe novas revisões.',
    blockedReason: '',
    disciplines: [],
  }
  if (isPublished || !approved) return closed
  const nextCode = `C${approved.code.slice(1)}`
  return {
    ...closed,
    mode: 'publish',
    nextCode,
    hint: `Aprovado pelo cliente${detail.approvedAt ? ` em ${formatDate(detail.approvedAt)}` : ''}: publique a ${nextCode} — o mesmo arquivo aprovado na ${approved.code}, sem novo envio.`,
  }
}

function sharePublishing(bundle: ProjectBundle, detail: ApiPhaseDetail): ModelPublishing {
  const sent = detail.revisions.filter((item) => item.state === 'shared')
  const nextCode = sheetRevision(sent.length + 1)
  const keys = planDisciplines(bundle)
  // A revision never replaces one the client is still analysing.
  const inAnalysis = detail.status === 'in_approval' ? sent.at(-1) : undefined
  return {
    mode: 'share',
    phase: detail.phase,
    nextCode,
    hint: `IFC4 · um arquivo por disciplina (${keys.length}) · o envio cria a revisão ${nextCode} e já fica disponível para o cliente (a verificação de interferências é feita antes, internamente).`,
    blockedReason: inAnalysis
      ? `A revisão ${inAnalysis.code} está em análise para aprovação do cliente${deadlineText(detail)}. A próxima revisão sobe depois da aprovação ou de um pedido de ajustes.`
      : '',
    disciplines: keys.map((key) => ({ key, name: DISCIPLINE_NAME[key] ?? key })),
  }
}

export function buildModelPublishing(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  detail: ApiPhaseDetail,
): ModelPublishing | null {
  if (!viewer.isTeam || !isActive(bundle) || detail.status === 'unavailable') return null
  let publishing: ModelPublishing
  if (detail.phase === 'preliminary') publishing = preliminaryPublishing(bundle, detail)
  else if (detail.status === 'approved') publishing = approvedPublishing(detail)
  else publishing = sharePublishing(bundle, detail)
  if (publishing.mode === 'closed' || coordinates(bundle, viewer)) return publishing
  return {
    ...publishing,
    blockedReason: 'Só o Master e o coordenador da Limeira do projeto publicam e sobem IFC.',
  }
}

/** Notes waiting for a new revision of the sheets of a discipline. */
function markedNotes(bundle: ProjectBundle, discipline: string): string[] {
  return bundle.notes
    .filter((note) => note.status === 'sent' && note.sheetCode?.split('-')[4] === discipline)
    .map((note) => note.code)
}

function releaseAction(bundle: ProjectBundle, latest: ApiSheetSet): SheetAction {
  const approved = sheetRevision(latest.rev)
  const revision = setRevision({ rev: latest.rev + 1, state: 'A2' })
  const codes = latest.sheets.map((sheet) => sheet.code)
  const these = codes.length === 1 ? 'esta prancha é a' : `estas ${codes.length} pranchas são as`
  return {
    kind: 'release',
    label: 'Subir para a obra',
    blockedReason: '',
    upload: {
      projectId: bundle.project.id,
      discipline: latest.discipline,
      revision,
      example: exampleName(bundle.project.id, latest.discipline, revision),
      approved,
      codes,
      declaration: `Declaro que ${these} da revisão ${approved} aprovada pelo cliente, só com o carimbo atualizado (revisão ${revision}, liberado para a obra — A2): nenhum desenho, cota ou nota mudou.`,
    },
  }
}

function sendAction(
  bundle: ProjectBundle,
  detail: ApiPhaseDetail,
  discipline: string,
  latest: ApiSheetSet | undefined,
): SheetAction {
  const revision = sheetRevision((latest?.rev ?? 0) + 1)
  const marked = markedNotes(bundle, discipline)
  const isInAnalysis = detail.status === 'in_approval' && latest && marked.length === 0
  return {
    kind: 'send',
    label: latest ? 'Nova revisão' : 'Subir pranchas',
    blockedReason: isInAnalysis
      ? `As pranchas estão em análise para aprovação do cliente${deadlineText(detail)}. A próxima revisão sobe depois da aprovação ou de um pedido de ajustes.`
      : '',
    upload: {
      projectId: bundle.project.id,
      discipline,
      name: DISCIPLINE_NAME[discipline] ?? discipline,
      revision,
      example: exampleName(bundle.project.id, discipline, revision),
      titles: Object.fromEntries((latest?.sheets ?? []).map((item) => [item.code, item.title])),
      markedNotes: marked,
    },
  }
}

export function buildSheetAction(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  discipline: string,
  latest: ApiSheetSet | undefined,
): SheetAction | null {
  const detail = bundle.phases.find((item) => PHASE_INFO[item.phase].kind === PHASE_KIND.sheets)
  if (!detail || detail.status === 'unavailable') return null
  if (!isActive(bundle) || !coordinates(bundle, viewer)) return null
  if (detail.status !== 'approved') return sendAction(bundle, detail, discipline, latest)
  return latest?.state === 'S3' ? releaseAction(bundle, latest) : null
}

/** A document Limeira creates: preliminary while the study is open, or complementary. */
export function buildNewDocument(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  group: ApiDocument['group'],
): NewDocument | null {
  if (!isActive(bundle) || !coordinates(bundle, viewer)) return null
  const preliminary = bundle.phases.find((item) => item.phase === 'preliminary')
  if (group === 'preliminary' && preliminary?.status === 'approved') return null
  const reports = new Set(
    bundle.documents.map((item) => item.code).filter((code) => code.includes(REPORT_PREFIX)),
  )
  const categories =
    group === 'complementary'
      ? Object.entries(DOCUMENT_CATEGORY_LABEL).map(([key, name]) => ({ key, name }))
      : []
  return {
    group,
    categories,
    suggestedCode: `${REPORT_PREFIX}${String(reports.size + 1).padStart(4, '0')}`,
  }
}

/** The api expects the type and the discipline in letters, after the volume and the level. */
const DOCUMENT_CODE = /^LIM-[A-Z0-9]{2}-[A-Z0-9]{2}-[A-Z]{2}-[A-Z]{3}-\d{4}$/

export function requireDocumentCode(code: string): void {
  if (!DOCUMENT_CODE.test(code)) {
    throw new ApiError('validation_failed', 'Código no padrão LIM-XX-XX-XX-XXX-0000.')
  }
}

export function requireOneFilePerDiscipline(entries: { discipline: string; file: File }[]): void {
  const wrong = entries.filter((entry) => !entry.file.name.toLowerCase().endsWith('.ifc'))
  if (wrong.length) {
    const names = wrong.map((entry) => entry.file.name).join(', ')
    throw new ApiError('validation_failed', `O modelo sobe em IFC: ${names}.`)
  }
  if (new Set(entries.map((entry) => entry.discipline)).size !== entries.length) {
    throw new ApiError('validation_failed', 'Escolha um arquivo para cada disciplina.')
  }
}

/** One PDF per sheet; its name says the project, the sheet and the revision being created. */
export function readSheetFiles(
  upload: SheetNaming & { titles?: Record<string, string> },
  files: File[],
): { code: string; title: string; file: File }[] {
  const pattern = new RegExp(
    `^${upload.projectId}-(LIM-[A-Z0-9]{2}-[A-Z0-9]{2}-DR-${upload.discipline}-[0-9]{4})_${upload.revision}\\.[pP][dD][fF]$`,
  )
  const sheets: { code: string; title: string; file: File }[] = []
  const wrong: string[] = []
  for (const file of files) {
    const code = pattern.exec(file.name)?.[1]
    if (!code || sheets.some((sheet) => sheet.code === code)) {
      wrong.push(file.name)
      continue
    }
    const title = upload.titles?.[code] ?? `Prancha ${code.split('-')[5]}`
    sheets.push({ code, title, file })
  }
  if (wrong.length) {
    throw new ApiError(
      'validation_failed',
      `Nome fora do padrão ou folha repetida (${upload.example}): ${wrong.join(', ')}.`,
    )
  }
  return sheets.sort((a, b) => a.code.localeCompare(b.code))
}

/** The released set has the sheets of the approved one, one stamped PDF each. */
export function readReleaseFiles(
  upload: ReleaseUpload,
  files: File[],
): { code: string; file: File }[] {
  const sheets = readSheetFiles(upload, files)
  const sent = sheets.map((sheet) => sheet.code)
  const missing = upload.codes.filter((code) => !sent.includes(code))
  const extra = sent.filter((code) => !upload.codes.includes(code))
  if (missing.length || extra.length) {
    const problems = [
      `O conjunto para a obra tem as mesmas folhas da ${upload.approved} aprovada.`,
      missing.length ? `Faltam: ${missing.join(', ')}.` : '',
      extra.length ? `Não estão na ${upload.approved}: ${extra.join(', ')}.` : '',
    ]
    throw new ApiError('validation_failed', problems.filter(Boolean).join(' '))
  }
  return sheets
}
