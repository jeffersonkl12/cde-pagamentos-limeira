import type { Plan } from '@constants/phase.constants'
import type { ProposalSegment, ProposalTag } from '@typings/proposal-view.types'

export const PROPOSAL_SEGMENT = { open: 'open', history: 'history' } as const

/** What each plan covers, as the client's prototype words it. */
export const PLAN_INCLUDES: Record<Plan, string> = {
  Lite: 'Arquitetura, estrutura e fundações',
  Full: 'Lite + instalações e coordenação',
  Ultra: 'Full + estimativas e planejamento vinculados ao projeto',
}

interface FilterOption {
  tag: ProposalTag
  team: string
  client: string
}

/** The situation chips of each segment. */
export const PROPOSAL_FILTERS: Record<ProposalSegment, FilterOption[]> = {
  open: [
    { tag: 'request', team: 'Pedidos para preparar', client: 'Pedidos em análise' },
    { tag: 'awaiting', team: 'Aguardando o cliente', client: 'Sua vez' },
    { tag: 'revision', team: 'Em revisão pela Limeira', client: 'Em revisão pela Limeira' },
    { tag: 'contracting', team: 'Em contratação', client: 'Em contratação' },
  ],
  history: [
    { tag: 'approved', team: 'Aprovadas', client: 'Aprovadas' },
    { tag: 'cancelled', team: 'Contratação cancelada', client: 'Contratação cancelada' },
    { tag: 'expired', team: 'Expiradas', client: 'Expiradas' },
    { tag: 'outOfScope', team: 'Fora do escopo', client: 'Fora do escopo' },
  ],
}

export const RENEWAL_DAYS = [7, 15, 30] as const

export const DEFAULT_RENEWAL_DAYS = 15

/** Shortest answer to a request Limeira will not take. */
export const OUT_OF_SCOPE_MIN_LENGTH = 20

/** The reply the prototype suggests when a request is out of what Limeira does. */
export const outOfScopeReply = (name: string): string =>
  `Olá! Obrigado pelo pedido de proposta para ${name}. Analisamos com cuidado o que você precisa e, infelizmente, este serviço não está dentro do que a Limeira faz: desenvolvemos projetos de edificações de padrão médio e alto — arquitetura, estrutura, hidrossanitário e elétrica — coordenados em BIM. Por isso, não vamos enviar uma proposta desta vez. Se surgir um empreendimento dentro desse escopo, será um prazer atender você.`

/** Share of the land, times the floors, suggested as the area of a proposal. */
export const SUGGESTED_OCCUPANCY = 0.6
