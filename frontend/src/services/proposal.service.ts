import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { canSeeProposals, isTeam } from '@services/permission.service'
import type { Proposal } from '@typings/proposal.types'
import { todayIso } from '@utils/date.utils'

function clientName(clientId: string): string {
  return db.clients.find((item) => item.id === clientId)?.tradeName ?? ''
}

function present(proposal: Proposal): Proposal {
  const expired = proposal.status === 'open' && proposal.expiresOn < todayIso()
  return {
    ...clone(proposal),
    effectiveStatus: expired ? 'expired' : proposal.status,
    clientName: clientName(proposal.clientId),
  }
}

/** Still the in-memory list: only the client screen reads it. The proposals area asks the api. */
export async function fetchProposals(): Promise<Proposal[]> {
  await wait()
  const actor = requireMockUser()
  if (!canSeeProposals(actor)) return []
  return db.proposals
    .filter((item) => isTeam(actor) || item.clientId === actor.clientId)
    .map(present)
    .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
}
