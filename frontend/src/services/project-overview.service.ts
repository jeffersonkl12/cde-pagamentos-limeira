/** Header, stage menu and what is waiting for each side. */
import { PHASE_INFO, type Phase } from '@constants/phase.constants'
import { LOG_KIND_LABEL, STAGES } from '@constants/stage.constants'
import type { ApiPendingItem } from '@typings/project-board.types'
import type {
  Banner,
  ContactView,
  HeroView,
  LogLine,
  PendingBox,
  PendingLine,
  ProjectBundle,
  ProjectViewer,
  StageItem,
  StageKey,
} from '@typings/project-view.types'
import { describeDeadline, diffDays, formatDate, formatDateTime, todayIso } from '@utils/date.utils'
import { countLabel } from '@utils/format.utils'
import { finalDelay, progressPercent } from './project-schedule.service'
import { projectFolderUrl } from './project-view.service'

const URGENT_DAYS = 2

export function stageKeyOf(phase: string | null): StageKey | null {
  return STAGES.find((stage) => stage.key === phase)?.key ?? null
}

/** The first stage still open; the executive one when everything before it is done. */
export function initialStage(bundle: ProjectBundle): StageKey {
  const open = bundle.phases.find(
    (phase) => phase.status !== 'approved' && phase.status !== 'unavailable',
  )
  return stageKeyOf(open?.phase ?? null) ?? 'executive'
}

/** Whether the person is the client coordinator, who decides for the company. */
export function decides(bundle: ProjectBundle, viewer: ProjectViewer): boolean {
  return bundle.project.coordClient?.id === viewer.id
}

export function buildHero(bundle: ProjectBundle, viewer: ProjectViewer): HeroView {
  const { project, schedule } = bundle
  const delay = finalDelay(bundle)
  const currentIndex = Math.max(
    0,
    schedule.rows.findIndex((row) => row.state === 'current'),
  )
  const current = schedule.rows[currentIndex]
  const next = schedule.rows[currentIndex + 1]
  const last = schedule.rows.at(-1)

  return {
    id: project.id,
    worksite: project.worksite,
    subtitle: `${project.location} · projeto ${project.id} · plano ${project.plan}`,
    isLate: delay > 0,
    statusText:
      delay > 0
        ? `Entrega reprogramada: +${countLabel(delay, 'dia', 'dias')}`
        : 'Em dia com o cronograma',
    percent: progressPercent(bundle),
    coordinators: [
      {
        role: 'Coordenador da Limeira',
        name: project.coordLimeira.name,
        email: project.coordLimeira.email,
      },
      {
        role: viewer.isTeam ? 'Coordenador do cliente' : 'Coordenador da sua empresa',
        name: project.coordClient?.name ?? null,
        email: project.coordClient?.email ?? null,
      },
    ],
    facts: [
      {
        label: 'Etapa atual',
        value: current ? PHASE_INFO[current.phase].title : '—',
        delay: null,
      },
      {
        label: 'Entrega desta etapa',
        value: current ? formatDate(current.forecastEndOn) : '—',
        delay:
          current && current.delayDays > 0
            ? `+${countLabel(current.delayDays, 'dia', 'dias')}`
            : null,
      },
      {
        label: 'Próxima etapa',
        value: next ? PHASE_INFO[next.phase].title : '—',
        delay: null,
      },
      {
        label: `Entrega final ${delay > 0 ? 'reprogramada' : 'prevista'}`,
        value: last ? formatDate(last.forecastEndOn) : '—',
        delay: null,
      },
    ],
    siblings: bundle.siblings,
  }
}

type Situation = Pick<StageItem, 'situation' | 'tone'>

function complementarySituation(bundle: ProjectBundle): Situation {
  const delivered = bundle.documents.filter(
    (item) => item.group === 'complementary' && !item.pending,
  )
  const count = new Set(delivered.map((item) => item.code)).size
  return {
    situation: count > 0 ? countLabel(count, 'documento', 'documentos') : 'Nenhum documento',
    tone: 'open',
  }
}

/** A stage not released yet: it waits for a payment or for the stage before it. */
function lockedSituation(bundle: ProjectBundle, index: number): Situation {
  const installment = bundle.pendings.client.find((item) => item.kind === 'payment')?.reference
  const previousDone = bundle.phases[index - 1]?.status === 'approved'
  return {
    situation:
      previousDone && installment
        ? `Aguarda o pagamento da parcela ${installment}`
        : 'Aguarda a etapa anterior',
    tone: 'locked',
  }
}

function stageSituation(bundle: ProjectBundle, viewer: ProjectViewer, key: StageKey): Situation {
  if (key === 'complementary') return complementarySituation(bundle)
  const index = bundle.phases.findIndex((phase) => phase.phase === key)
  const phase = bundle.phases[index]
  if (!phase || phase.status === 'unavailable') return lockedSituation(bundle, index)
  if (phase.status === 'approved') {
    return { situation: key === 'preliminary' ? 'Concluída' : 'Aprovada', tone: 'done' }
  }
  if (phase.status === 'adjustments_requested') return { situation: 'Em revisão', tone: 'open' }
  if (phase.status === 'in_approval') {
    return {
      situation: viewer.isTeam ? 'Para aprovação do cliente' : 'Para sua aprovação',
      tone: 'waiting',
    }
  }
  return {
    situation: key === 'preliminary' ? 'Em andamento' : 'Em desenvolvimento',
    tone: 'open',
  }
}

export function buildStageItems(bundle: ProjectBundle, viewer: ProjectViewer): StageItem[] {
  return STAGES.map((stage) => ({
    key: stage.key,
    name: stage.name,
    ...stageSituation(bundle, viewer, stage.key),
  }))
}

/** The api sends the revisions of a code oldest first. */
function latestDocument(bundle: ProjectBundle, code: string | null) {
  return bundle.documents.filter((item) => item.code === code).at(-1)
}

function documentName(bundle: ProjectBundle, code: string | null): string {
  return latestDocument(bundle, code)?.name ?? code ?? 'documento'
}

function documentStage(bundle: ProjectBundle, code: string | null): StageKey {
  const group = latestDocument(bundle, code)?.group
  return group === 'complementary' ? 'complementary' : 'preliminary'
}

type LineText = Pick<PendingLine, 'kind' | 'text' | 'target'>

/** What each kind of pending item reads as, and where it is solved. */
const DESCRIBE: Record<string, (item: ApiPendingItem, bundle: ProjectBundle) => LineText> = {
  approval: (item) => ({
    kind: 'Aprovação',
    text: item.phase ? PHASE_INFO[item.phase].title : 'Etapa do projeto',
    target: stageKeyOf(item.phase),
  }),
  note: (item, bundle) => {
    const note = bundle.notes.find(
      (candidate) => candidate.code === item.reference || candidate.id === item.reference,
    )
    return {
      kind: item.phase === 'executive' ? 'Comentário' : 'Nota',
      text: note?.title ?? item.reference ?? 'Responder',
      target: stageKeyOf(item.phase),
    }
  },
  payment: (item) => ({
    kind: 'Pagamento',
    text: `Pagamento da parcela ${item.reference ?? ''}`,
    target: null,
  }),
  returned_file: (item, bundle) => ({
    kind: 'Arquivo',
    text: `Nova versão: ${documentName(bundle, item.reference)}`,
    target: documentStage(bundle, item.reference),
  }),
  document_upload: (item, bundle) => ({
    kind: 'Arquivo',
    text: `Enviar: ${documentName(bundle, item.reference)}`,
    target: documentStage(bundle, item.reference),
  }),
  document_review: (item, bundle) => ({
    kind: 'Arquivo do cliente',
    text: `Conferir: ${documentName(bundle, item.reference)}`,
    target: documentStage(bundle, item.reference),
  }),
  replanning_acknowledgement: () => ({
    kind: 'Cronograma',
    text: 'Registrar ciência do novo cronograma',
    target: 'schedule',
  }),
  replanning_decision: () => ({
    kind: 'Cronograma',
    text: 'Aprovar o replanejamento',
    target: 'schedule',
  }),
  receipt_review: (item) => ({
    kind: 'Pagamento',
    text: `Conferir o comprovante da parcela ${item.reference ?? ''}`,
    target: null,
  }),
  share_revision: (item) => ({
    kind: 'Entrega',
    text: `Compartilhar a revisão — ${item.phase ? PHASE_INFO[item.phase].title : ''}`,
    target: stageKeyOf(item.phase),
  }),
  adjust_revision: (item) => ({
    kind: 'Entrega',
    text: `Nova revisão com os ajustes — ${item.phase ? PHASE_INFO[item.phase].title : ''}`,
    target: stageKeyOf(item.phase as Phase | null),
  }),
}

function toLines(
  bundle: ProjectBundle,
  items: ApiPendingItem[],
  deadlineLabel: string,
): PendingLine[] {
  return items.map((item, index) => {
    const described = DESCRIBE[item.kind]?.(item, bundle) ?? {
      kind: 'Pendência',
      text: item.reference ?? item.kind,
      target: stageKeyOf(item.phase),
    }
    return {
      ...described,
      key: `${item.kind}-${item.reference ?? item.phase ?? index}-${index}`,
      deadline: item.dueOn
        ? `${deadlineLabel}: ${formatDate(item.dueOn)} (${describeDeadline(item.dueOn)})`
        : null,
      isUrgent: item.dueOn !== null && diffDays(todayIso(), item.dueOn) <= URGENT_DAYS,
    }
  })
}

export function buildPendingBoxes(bundle: ProjectBundle, viewer: ProjectViewer): PendingBox[] {
  const { pendings } = bundle
  const isLate = finalDelay(bundle) > 0
  const boxes: PendingBox[] = []
  if (viewer.isTeam && pendings.limeira.length > 0) {
    boxes.push({
      title: 'Entregas pendentes',
      isLate,
      lines: toLines(bundle, pendings.limeira, 'Prazo'),
    })
  }
  if (pendings.client.length > 0) {
    const isMine = !viewer.isTeam && decides(bundle, viewer)
    const othersTitle = viewer.isTeam ? 'Aguardando o cliente' : 'Aguardando a empresa'
    boxes.push({
      title: isMine ? 'Aguardando você' : othersTitle,
      isLate,
      lines: toLines(bundle, pendings.client, isMine ? 'Seu prazo' : 'Prazo do cliente'),
    })
  }
  return boxes
}

/** The state of the whole project, when it is not simply running. */
export function buildBanners(bundle: ProjectBundle, viewer: ProjectViewer): Banner[] {
  const { cancelled, archived } = bundle.project
  if (cancelled) {
    return [
      {
        key: 'cancelled',
        title: `Projeto cancelado em ${formatDate(cancelled.at)}`,
        text: `Cancelado por ${cancelled.byName}. Motivo: ${cancelled.reason}`,
        isAlert: true,
      },
    ]
  }
  if (archived) {
    return [
      {
        key: 'archived',
        title: `Projeto arquivado em ${formatDate(archived.at)}`,
        text: 'Somente consulta: nada mais pode ser enviado ou decidido.',
        isAlert: false,
      },
    ]
  }
  if (!bundle.schedule.paused) return []
  const installment = bundle.pendings.client.find((item) => item.kind === 'payment')?.reference
  const client = viewer.isTeam ? 'o cliente' : 'a sua empresa'
  return [
    {
      key: 'paused',
      title: 'Projeto pausado',
      text: installment
        ? `Aguardando o pagamento da parcela ${installment}.`
        : `Aguardando ${client} para continuar.`,
      isAlert: true,
    },
  ]
}

/** Where to download everything, once the last stage is approved or the project is closed. */
export function buildDelivery(bundle: ProjectBundle): { text: string; href: string } | null {
  const executive = bundle.phases.find((phase) => phase.phase === 'executive')
  const { cancelled, archived, id } = bundle.project
  if (executive?.status !== 'approved' && !cancelled && !archived) return null
  return {
    text:
      executive?.status === 'approved'
        ? 'Projeto executivo aprovado: baixe a pasta com os modelos, as pranchas e os documentos.'
        : 'Baixe a pasta com o que foi entregue neste projeto.',
    href: projectFolderUrl(id),
  }
}

/** Who to talk to for what does not fit in a note. */
export function buildContact(bundle: ProjectBundle, viewer: ProjectViewer): ContactView {
  const { project } = bundle
  const person = viewer.isTeam ? project.coordClient : project.coordLimeira
  const title = viewer.isTeam ? 'Coordenador do cliente' : 'Dúvidas sobre este projeto?'
  if (!person) {
    return {
      title,
      text: 'O cliente ainda não indicou o coordenador deste projeto.',
      whatsapp: null,
      email: null,
    }
  }
  const text = viewer.isTeam
    ? `${[person.name, person.email, person.phone].filter(Boolean).join(' · ')} — prefira as notas para o que for do modelo: ficam registradas no projeto.`
    : 'A coordenação responde em até 1 dia útil.'
  const phone = person.phone?.replace(/\D/g, '')
  const subject = encodeURIComponent(`${project.id} — ${project.worksite}`)
  return {
    title,
    text,
    whatsapp: phone ? `https://wa.me/55${phone}` : null,
    email: `mailto:${person.email}?subject=${subject}`,
  }
}

/** The project log, newest first. */
export function buildLog(bundle: ProjectBundle, viewer: ProjectViewer): LogLine[] {
  const tags = {
    limeira: 'Limeira',
    client: viewer.isTeam ? 'Cliente' : 'Sua empresa',
    system: 'Sistema',
  }
  return [...bundle.log]
    .sort((a, b) => b.id - a.id)
    .map((entry) => ({
      id: entry.id,
      at: formatDateTime(entry.at),
      who: entry.who,
      side: entry.side,
      tag: tags[entry.side],
      type: LOG_KIND_LABEL[entry.kind] ?? entry.kind,
      text: entry.text,
    }))
}

export function logAsText(lines: LogLine[]): string {
  return lines
    .map((line) => `${line.at}\t${line.who} (${line.tag})\t${line.type}\t${line.text}`)
    .join('\n')
}
