import type { PhaseStatus } from '@constants/phase.constants'

/** Visual tone of a status badge; maps to a `Badge` variant. */
export type Tone = 'success' | 'warning' | 'info' | 'brand' | 'muted' | 'destructive' | 'default'

export interface StatusView {
  label: string
  tone: Tone
}

// ---------- Project phases ----------

export const PHASE_STATUS_VIEW: Record<PhaseStatus, StatusView> = {
  unavailable: { label: 'Aguardando a etapa anterior', tone: 'muted' },
  available: { label: 'Em andamento', tone: 'info' },
  in_approval: { label: 'Para sua aprovação', tone: 'brand' },
  adjustments_requested: { label: 'Ajustes pedidos', tone: 'warning' },
  approved: { label: 'Concluída', tone: 'success' },
}

// ---------- Notes ----------

export const NOTE_KIND = { comment: 'comment', question: 'question', issue: 'issue' } as const
export type NoteKind = (typeof NOTE_KIND)[keyof typeof NOTE_KIND]

export const NOTE_KIND_LABEL: Record<NoteKind, string> = {
  comment: 'Comentário',
  question: 'Dúvida',
  issue: 'Problema',
}

export const NOTE_STATUS = {
  open: 'open',
  answered: 'answered',
  sent: 'sent',
  addressed: 'addressed',
  closed: 'closed',
} as const
export type NoteStatus = (typeof NOTE_STATUS)[keyof typeof NOTE_STATUS]

export const NOTE_STATUS_VIEW: Record<NoteStatus, StatusView> = {
  open: { label: 'Aberta', tone: 'warning' },
  answered: { label: 'Respondida', tone: 'info' },
  sent: { label: 'Enviada à Limeira', tone: 'info' },
  addressed: { label: 'Atendida — confira', tone: 'brand' },
  closed: { label: 'Encerrada', tone: 'success' },
}

export const NOTE_TURN = { limeira: 'limeira', client: 'client', none: 'none' } as const
export type NoteTurn = (typeof NOTE_TURN)[keyof typeof NOTE_TURN]

// ---------- Proposals and contracting ----------

export const PROPOSAL_STATUS = {
  open: 'open',
  revision: 'revision',
  approved: 'approved',
  expired: 'expired',
} as const
export type ProposalStatus = (typeof PROPOSAL_STATUS)[keyof typeof PROPOSAL_STATUS]

/** The same statuses told from the Limeira side. */
export const PROPOSAL_STATUS_VIEW_TEAM: Record<ProposalStatus, StatusView> = {
  open: { label: 'Aguardando o cliente', tone: 'info' },
  revision: { label: 'Cliente pediu ajustes', tone: 'warning' },
  approved: { label: 'Aprovada', tone: 'success' },
  expired: { label: 'Expirada', tone: 'muted' },
}

export const PROPOSAL_STATUS_VIEW: Record<ProposalStatus, StatusView> = {
  open: { label: 'Aguardando sua decisão', tone: 'brand' },
  revision: { label: 'Em revisão pela Limeira', tone: 'info' },
  approved: { label: 'Aprovada', tone: 'success' },
  expired: { label: 'Expirada', tone: 'muted' },
}

export const CONTRACT_STAGE = {
  contract: 'contract',
  signature: 'signature',
  payment: 'payment',
  start: 'start',
  started: 'started',
  cancelled: 'cancelled',
} as const
export type ContractStage = (typeof CONTRACT_STAGE)[keyof typeof CONTRACT_STAGE]

/** Steps of a proposal, from the request to the project start. */
export const PROPOSAL_STEPS = [
  { key: 'request', label: 'Pedido' },
  { key: 'proposal', label: 'Proposta' },
  { key: 'approval', label: 'Aprovação' },
  { key: 'contract', label: 'Contrato' },
  { key: 'payment', label: 'Pagamento' },
  { key: 'start', label: 'Início' },
] as const
export type ProposalStepKey = (typeof PROPOSAL_STEPS)[number]['key']

// ---------- Payments ----------

export const INSTALLMENT_STATUS = {
  planned: 'planned',
  charged: 'charged',
  overdue: 'overdue',
  receiptSent: 'receipt_sent',
  receiptReturned: 'receipt_returned',
  paid: 'paid',
} as const
export type InstallmentStatus = (typeof INSTALLMENT_STATUS)[keyof typeof INSTALLMENT_STATUS]

export const INSTALLMENT_STATUS_VIEW: Record<InstallmentStatus, StatusView> = {
  planned: { label: 'Prevista', tone: 'muted' },
  charged: { label: 'Aguardando pagamento', tone: 'brand' },
  overdue: { label: 'Atrasada', tone: 'destructive' },
  receipt_sent: { label: 'Comprovante em análise', tone: 'info' },
  receipt_returned: { label: 'Comprovante devolvido', tone: 'warning' },
  paid: { label: 'Paga', tone: 'success' },
}

export const MILESTONE_LABEL = {
  contract_signed: 'Assinatura do contrato',
  basic_approved: 'Aprovação do projeto básico',
  executive_approved: 'Aprovação do projeto executivo',
} as const
export type MilestoneKey = keyof typeof MILESTONE_LABEL

// ---------- Documents ----------

export const DOCUMENT_GROUP = {
  preliminary: 'preliminary',
  complementary: 'complementary',
} as const
export type DocumentGroup = (typeof DOCUMENT_GROUP)[keyof typeof DOCUMENT_GROUP]

export const DOCUMENT_REVIEW = {
  pending: 'pending',
  approved: 'approved',
  returned: 'returned',
} as const
export type DocumentReview = (typeof DOCUMENT_REVIEW)[keyof typeof DOCUMENT_REVIEW]

export const DOCUMENT_REVIEW_VIEW: Record<DocumentReview, StatusView> = {
  pending: { label: 'A Limeira está conferindo', tone: 'info' },
  approved: { label: 'Aprovado pela Limeira', tone: 'success' },
  returned: { label: 'Devolvido — envie de novo', tone: 'warning' },
}

export const DOCUMENT_CATEGORY_LABEL = {
  information_management: 'Gestão da informação',
  calculation_reports: 'Memórias de cálculo',
  descriptive_memorials: 'Memoriais descritivos',
  material_lists: 'Listas de materiais e quantitativos',
  technical_specifications: 'Especificações técnicas',
  technical_responsibility: 'Responsabilidade técnica (ART/RRT)',
  reports: 'Relatórios',
  user_manual: 'Manual de uso, operação e manutenção',
} as const
export type DocumentCategory = keyof typeof DOCUMENT_CATEGORY_LABEL

// ---------- Pending actions ----------

export const PENDING_KIND = {
  approvePhase: 'approve_phase',
  answerNote: 'answer_note',
  conferNote: 'confer_note',
  resendDocument: 'resend_document',
  decideProposal: 'decide_proposal',
  signContract: 'sign_contract',
  payInstallment: 'pay_installment',
  acknowledgeReplanning: 'acknowledge_replanning',
  publishRevision: 'publish_revision',
  publishC: 'publish_c',
  conferDocument: 'confer_document',
  sendContract: 'send_contract',
  confirmReceipt: 'confirm_receipt',
  startProject: 'start_project',
  prepareProposal: 'prepare_proposal',
  reviseProposal: 'revise_proposal',
} as const
export type PendingKind = (typeof PENDING_KIND)[keyof typeof PENDING_KIND]
