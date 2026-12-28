import {
  canAddPeople,
  canApproveProposal,
  canDecide,
  canEditPeople,
  canManageClients,
  canPay,
  canSeePayments,
  canSeePeople,
  canSeeProposals,
  canSeeValues,
  canWriteNotes,
  isClientCoordinator,
  isLimeiraCoordinator,
  isTeam,
} from '@services/permission.service'
import { useSessionStore } from '@stores/session.store'
import type { Actor } from '@typings/people.types'
import type { Project } from '@typings/project.types'
import { computed } from 'vue'

/** What the signed-in person may do. The server enforces the same rules; the UI only hides the rest. */
export function usePermissions() {
  const session = useSessionStore()

  function rule(check: (actor: Actor) => boolean) {
    return computed(() => session.actor !== null && check(session.actor))
  }

  function forProject(project: Project) {
    const actor = session.actor
    return {
      isClientCoordinator: actor !== null && isClientCoordinator(actor, project),
      isLimeiraCoordinator: actor !== null && isLimeiraCoordinator(actor, project),
      canDecide: actor !== null && canDecide(actor, project),
      canWriteNotes: actor !== null && canWriteNotes(actor, project),
    }
  }

  return {
    isTeam: rule(isTeam),
    canSeeValues: rule(canSeeValues),
    canSeeProposals: rule(canSeeProposals),
    canSeePayments: rule(canSeePayments),
    canApproveProposal: rule(canApproveProposal),
    canPay: rule(canPay),
    canSeePeople: rule(canSeePeople),
    canAddPeople: rule(canAddPeople),
    canEditPeople: rule(canEditPeople),
    canManageClients: rule(canManageClients),
    forProject,
  }
}
