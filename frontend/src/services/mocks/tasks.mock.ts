import { APPROVABLE_PHASES, PHASE_INFO, PHASE_STATUS, type Phase } from '@constants/phase.constants'
import { PENDING_KIND, type PendingKind } from '@constants/status.constants'
import {
  canApproveProposal,
  canDecide,
  canPay,
  canSeeProposals,
  isLimeiraCoordinator,
  isTeam,
} from '@services/permission.service'
import type { Actor } from '@typings/people.types'
import type { Project } from '@typings/project.types'
import type { Task } from '@typings/task.types'
import { todayIso } from '@utils/date.utils'
import { db, visibleProjects } from './db.mock'
import { phaseStatus, stateOf } from './derive.mock'

interface TaskInput {
  id: string
  kind: PendingKind
  title: string
  context: string
  detail: string
  dueOn?: string | null
  path: string
  actionLabel: string
  projectId?: string | null
  phase?: Phase | null
}

function task(input: TaskInput): Task {
  const dueOn = input.dueOn ?? null
  return {
    ...input,
    dueOn,
    overdue: dueOn !== null && dueOn < todayIso(),
    projectId: input.projectId ?? null,
    phase: input.phase ?? null,
  }
}

function clientProjectTasks(actor: Actor, project: Project): Task[] {
  const tasks: Task[] = []
  const base = `/projetos/${project.id}`
  if (canDecide(actor, project)) {
    for (const phase of APPROVABLE_PHASES) {
      if (phaseStatus(project, phase) !== PHASE_STATUS.inApproval) continue
      tasks.push(
        task({
          id: `approve-${project.id}-${phase}`,
          kind: PENDING_KIND.approvePhase,
          title: `Aprovar o ${PHASE_INFO[phase].title.toLowerCase()}`,
          context: project.worksite,
          detail: 'A Limeira enviou uma nova versão para você conferir.',
          dueOn: stateOf(project.id, phase).approvalDueOn,
          path: `${base}/etapas/${phase}`,
          actionLabel: 'Conferir e aprovar',
          projectId: project.id,
          phase,
        }),
      )
    }
    for (const note of db.notes.filter(
      (item) => item.projectId === project.id && item.turn === 'client' && item.status !== 'closed',
    )) {
      tasks.push(
        task({
          id: `note-${note.id}`,
          kind: PENDING_KIND.conferNote,
          title:
            note.status === 'addressed'
              ? `Conferir a nota “${note.title}”`
              : `Responder à nota “${note.title}”`,
          context: project.worksite,
          detail:
            note.status === 'addressed'
              ? 'A Limeira atendeu o seu pedido. Confira e encerre.'
              : 'A Limeira respondeu. Veja a resposta.',
          dueOn: note.deadline,
          path: `${base}/notas`,
          actionLabel: 'Conferir',
          projectId: project.id,
          phase: note.phase,
        }),
      )
    }
  }
  for (const document of db.documents[project.id] ?? []) {
    if (document.side !== 'client' || document.review !== 'returned') continue
    tasks.push(
      task({
        id: `doc-${document.id}`,
        kind: PENDING_KIND.resendDocument,
        title: `Enviar nova versão: ${document.name}`,
        context: project.worksite,
        detail: document.returnReason || 'A Limeira devolveu o arquivo.',
        dueOn: null,
        path: `${base}/documentos`,
        actionLabel: 'Enviar arquivo',
        projectId: project.id,
        phase: 'preliminary',
      }),
    )
  }
  for (const replanning of db.replannings.filter(
    (item) => item.projectId === project.id && item.status === 'proposed',
  )) {
    if (!canDecide(actor, project)) continue
    tasks.push(
      task({
        id: `replan-${replanning.id}`,
        kind: PENDING_KIND.acknowledgeReplanning,
        title: 'Ver a nova data de entrega',
        context: project.worksite,
        detail: 'A Limeira propôs um novo cronograma e espera a sua resposta.',
        dueOn: replanning.decisionDueOn,
        path: `${base}/cronograma`,
        actionLabel: 'Ver proposta de data',
        projectId: project.id,
      }),
    )
  }
  return tasks
}

function clientCommercialTasks(actor: Actor): Task[] {
  if (!canSeeProposals(actor)) return []
  const tasks: Task[] = []
  for (const proposal of db.proposals.filter((item) => item.clientId === actor.clientId)) {
    const path = `/propostas/${proposal.id}`
    if (proposal.effectiveStatus === 'open' && canApproveProposal(actor)) {
      tasks.push(
        task({
          id: `decide-${proposal.id}`,
          kind: PENDING_KIND.decideProposal,
          title: `Decidir sobre a proposta “${proposal.worksite}”`,
          context: 'Proposta comercial',
          detail: 'Aprove, peça ajustes ou deixe a validade correr.',
          dueOn: proposal.expiresOn,
          path,
          actionLabel: 'Ver proposta',
        }),
      )
    }
    const contract = db.contracts[proposal.id]
    if (!contract) continue
    const unsigned = contract.signatories.some(
      (item) => item.side === 'client' && item.name === actor.name && !item.signedAt,
    )
    if (contract.stage === 'signature' && unsigned) {
      tasks.push(
        task({
          id: `sign-${proposal.id}`,
          kind: PENDING_KIND.signContract,
          title: `Assinar o contrato de “${proposal.worksite}”`,
          context: 'Contratação',
          detail: 'O contrato já está pronto para a sua assinatura.',
          dueOn: contract.signatureDueOn,
          path,
          actionLabel: 'Assinar contrato',
        }),
      )
    }
    for (const installment of contract.installments) {
      if (
        !canPay(actor) ||
        !['charged', 'overdue', 'receipt_returned'].includes(installment.status)
      )
        continue
      tasks.push(
        task({
          id: `pay-${proposal.id}-${installment.n}`,
          kind: PENDING_KIND.payInstallment,
          title: `Pagar a parcela ${installment.n} de “${proposal.worksite}”`,
          context: 'Pagamentos',
          detail: installment.milestone,
          dueOn: installment.dueOn,
          path: '/pagamentos',
          actionLabel: 'Pagar',
        }),
      )
    }
  }
  return tasks
}

function teamProjectTasks(actor: Actor, project: Project): Task[] {
  if (!isLimeiraCoordinator(actor, project)) return []
  const tasks: Task[] = []
  const base = `/projetos/${project.id}`
  for (const note of db.notes.filter(
    (item) => item.projectId === project.id && item.turn === 'limeira' && item.status !== 'closed',
  )) {
    tasks.push(
      task({
        id: `reply-${note.id}`,
        kind: PENDING_KIND.answerNote,
        title: `Responder à nota “${note.title}”`,
        context: `${project.worksite} · ${project.clientName}`,
        detail: `${note.authorName} aguarda a resposta da Limeira.`,
        dueOn: note.deadline,
        path: `${base}/notas`,
        actionLabel: 'Responder',
        projectId: project.id,
        phase: note.phase,
      }),
    )
  }
  for (const document of db.documents[project.id] ?? []) {
    if (document.side !== 'client' || document.review !== 'pending') continue
    tasks.push(
      task({
        id: `confer-${document.id}`,
        kind: PENDING_KIND.conferDocument,
        title: `Conferir o documento “${document.name}”`,
        context: `${project.worksite} · ${project.clientName}`,
        detail: 'Enviado pelo cliente e aguardando conferência.',
        dueOn: document.reviewDueOn,
        path: `${base}/documentos`,
        actionLabel: 'Conferir',
        projectId: project.id,
        phase: 'preliminary',
      }),
    )
  }
  for (const phase of APPROVABLE_PHASES) {
    const state = stateOf(project.id, phase)
    const status = phaseStatus(project, phase)
    const shared = state.revisions.at(-1)
    if (status === PHASE_STATUS.adjustmentsRequested) {
      tasks.push(
        task({
          id: `revise-${project.id}-${phase}`,
          kind: PENDING_KIND.publishRevision,
          title: `Enviar nova versão: ${PHASE_INFO[phase].title.toLowerCase()}`,
          context: `${project.worksite} · ${project.clientName}`,
          detail: `O cliente pediu ajustes: “${state.adjustments?.notes ?? ''}”`,
          dueOn: null,
          path: `${base}/etapas/${phase}`,
          actionLabel: 'Subir revisão',
          projectId: project.id,
          phase,
        }),
      )
    }
    const needsPublication = status === PHASE_STATUS.approved && shared && shared.state === 'shared'
    const executiveSetsPending =
      phase === 'executive' &&
      status === PHASE_STATUS.approved &&
      state.sets.some((set) => set.state === 'S3')
    if (needsPublication || executiveSetsPending) {
      tasks.push(
        task({
          id: `publish-${project.id}-${phase}`,
          kind: PENDING_KIND.publishC,
          title: `Publicar a versão final: ${PHASE_INFO[phase].title.toLowerCase()}`,
          context: `${project.worksite} · ${project.clientName}`,
          detail: 'O cliente aprovou. Publique a versão para obra.',
          dueOn: null,
          path: `${base}/etapas/${phase}`,
          actionLabel: 'Publicar',
          projectId: project.id,
          phase,
        }),
      )
    }
  }
  return tasks
}

function teamCommercialTasks(actor: Actor): Task[] {
  if (!canSeeProposals(actor)) return []
  const tasks: Task[] = []
  for (const request of db.requests.filter((item) => !item.proposalId && !item.outOfScope)) {
    tasks.push(
      task({
        id: `prepare-${request.id}`,
        kind: PENDING_KIND.prepareProposal,
        title: `Preparar a proposta de “${request.answers.name}”`,
        context: request.clientName,
        detail: 'Pedido novo, aguardando a proposta da Limeira.',
        dueOn: request.responseDueOn,
        path: '/pedidos',
        actionLabel: 'Preparar proposta',
      }),
    )
  }
  for (const proposal of db.proposals) {
    const clientName = db.clients.find((item) => item.id === proposal.clientId)?.tradeName ?? ''
    if (proposal.effectiveStatus === 'revision' && proposal.adjustments) {
      tasks.push(
        task({
          id: `revise-prop-${proposal.id}`,
          kind: PENDING_KIND.reviseProposal,
          title: `Enviar a proposta revisada de “${proposal.worksite}”`,
          context: clientName,
          detail: `Pedido de ajustes: “${proposal.adjustments.notes}”`,
          dueOn: proposal.newVersionDueOn,
          path: `/propostas/${proposal.id}`,
          actionLabel: 'Revisar proposta',
        }),
      )
    }
    const contract = db.contracts[proposal.id]
    if (!contract) continue
    const path = `/propostas/${proposal.id}`
    if (contract.stage === 'contract') {
      tasks.push(
        task({
          id: `send-${proposal.id}`,
          kind: PENDING_KIND.sendContract,
          title: `Enviar o contrato de “${proposal.worksite}”`,
          context: clientName,
          detail: 'A proposta foi aprovada.',
          dueOn: contract.sendDueOn,
          path,
          actionLabel: 'Enviar contrato',
        }),
      )
    }
    if (contract.stage === 'start') {
      tasks.push(
        task({
          id: `start-${proposal.id}`,
          kind: PENDING_KIND.startProject,
          title: `Iniciar o projeto “${proposal.worksite}”`,
          context: clientName,
          detail: 'Contrato assinado e primeira parcela paga.',
          path,
          actionLabel: 'Iniciar projeto',
        }),
      )
    }
    for (const installment of contract.installments) {
      if (installment.status !== 'receipt_sent') continue
      tasks.push(
        task({
          id: `receipt-${proposal.id}-${installment.n}`,
          kind: PENDING_KIND.confirmReceipt,
          title: `Confirmar o comprovante da parcela ${installment.n}`,
          context: `${proposal.worksite} · ${clientName}`,
          detail: 'O cliente enviou o comprovante.',
          path: '/pagamentos',
          actionLabel: 'Conferir',
        }),
      )
    }
  }
  return tasks
}

function byUrgency(a: Task, b: Task): number {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
  return (a.dueOn ?? '9999-12-31').localeCompare(b.dueOn ?? '9999-12-31')
}

export function buildTasks(actor: Actor): Task[] {
  const projects = visibleProjects(actor).filter((project) => !project.cancelled)
  const tasks = isTeam(actor)
    ? [
        ...projects.flatMap((project) => teamProjectTasks(actor, project)),
        ...teamCommercialTasks(actor),
      ]
    : [
        ...projects.flatMap((project) => clientProjectTasks(actor, project)),
        ...clientCommercialTasks(actor),
      ]
  return tasks.sort(byUrgency)
}
