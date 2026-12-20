import { CONTRACT_STAGE } from '@constants/status.constants'
import type { Contract, Proposal } from '@typings/proposal.types'

/** Index of the current step in `PROPOSAL_STEPS`: 0 request … 5 start. */
export function getProposalStepIndex(proposal: Proposal, contract: Contract | null): number {
  if (!contract) return proposal.effectiveStatus === 'approved' ? 3 : 1
  switch (contract.stage) {
    case CONTRACT_STAGE.contract:
    case CONTRACT_STAGE.signature:
      return 3
    case CONTRACT_STAGE.payment:
    case CONTRACT_STAGE.start:
      return 4
    case CONTRACT_STAGE.started:
      return 5
    default:
      return 3
  }
}

function describeContractTurn(contract: Contract, isTeam: boolean): string {
  switch (contract.stage) {
    case CONTRACT_STAGE.contract:
      if (isTeam) return 'Agora é a sua vez: enviar o contrato para assinatura.'
      return contract.changeRequest
        ? 'A Limeira está ajustando o contrato.'
        : 'A Limeira está preparando o contrato.'
    case CONTRACT_STAGE.signature:
      return isTeam ? 'Aguardando a assinatura do cliente.' : 'Agora é a vez de assinar o contrato.'
    case CONTRACT_STAGE.payment:
      return isTeam
        ? 'Aguardando o pagamento da primeira parcela.'
        : 'Agora é a vez de pagar a primeira parcela.'
    case CONTRACT_STAGE.start:
      return isTeam ? 'Agora é a sua vez: abrir o projeto.' : 'A Limeira vai abrir o seu projeto.'
    case CONTRACT_STAGE.started:
      return 'Projeto em andamento.'
    default:
      return 'Contratação cancelada.'
  }
}

/** Whose move it is, in words, told from the point of view of the client or of the Limeira team. */
export function describeProposalTurn(
  proposal: Proposal,
  contract: Contract | null,
  isTeam: boolean,
): string {
  if (proposal.effectiveStatus === 'expired') {
    return isTeam
      ? 'A validade acabou. Renove a proposta se o cliente ainda tiver interesse.'
      : 'A validade acabou. Fale com a Limeira para renovar.'
  }
  if (proposal.effectiveStatus === 'revision') {
    return isTeam
      ? 'Agora é a sua vez: enviar uma nova versão da proposta.'
      : 'A Limeira está ajustando a proposta.'
  }
  if (proposal.effectiveStatus === 'open') {
    return isTeam
      ? 'Aguardando a decisão do cliente.'
      : 'Agora é a sua vez: decidir sobre a proposta.'
  }
  if (!contract) return isTeam ? 'Prepare o contrato.' : 'A Limeira está preparando o contrato.'
  return describeContractTurn(contract, isTeam)
}
