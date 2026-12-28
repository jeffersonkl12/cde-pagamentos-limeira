import { SIDE, USER_ROLE } from '@constants/access.constants'
import type { Me } from '@typings/auth.types'
import type { Actor } from '@typings/people.types'
import type { Project } from '@typings/project.types'

/** Permission rules of the portal (spec section 4.2). The server enforces them too; the UI only hides what is not allowed. */

/** What the permission rules need to know about the signed-in person. */
export function toActor(me: Me): Actor {
  return {
    id: me.id,
    side: me.side,
    role: me.role,
    name: me.name,
    clientId: me.client?.id ?? null,
    canAddPeople: me.canAddPeople,
  }
}

export function isTeam(actor: Actor): boolean {
  return actor.side === SIDE.limeira
}

export function isProjectVisible(actor: Actor, project: Project): boolean {
  if (isTeam(actor)) {
    if (actor.role !== USER_ROLE.staff) return true
    return (
      project.coordLimeira?.id === actor.id ||
      Object.values(project.responsibles).includes(actor.name)
    )
  }
  if (project.clientId !== actor.clientId) return false
  if (actor.role === USER_ROLE.master || actor.role === USER_ROLE.manager) return true
  if (actor.role === USER_ROLE.finance) return false
  return project.assignments.some((assignment) => assignment.userId === actor.id)
}

/** The client coordinator of a project is the only client person who decides, writes notes and approves. */
export function isClientCoordinator(actor: Actor, project: Project): boolean {
  return actor.side === SIDE.client && project.coordClient?.id === actor.id && !project.cancelled
}

export function isLimeiraCoordinator(actor: Actor, project: Project): boolean {
  if (!isTeam(actor) || project.cancelled) return false
  return actor.role === USER_ROLE.master || project.coordLimeira?.id === actor.id
}

export function canDecide(actor: Actor, project: Project): boolean {
  return isClientCoordinator(actor, project)
}

export function canWriteNotes(actor: Actor, project: Project): boolean {
  return isClientCoordinator(actor, project) || isLimeiraCoordinator(actor, project)
}

export function canSeeValues(actor: Actor): boolean {
  if (isTeam(actor)) return actor.role === USER_ROLE.master
  return actor.role === USER_ROLE.master || actor.role === USER_ROLE.finance
}

export function canSeeProposals(actor: Actor): boolean {
  if (isTeam(actor)) return actor.role === USER_ROLE.master
  return actor.role === USER_ROLE.master || actor.role === USER_ROLE.finance
}

export function canSeePayments(actor: Actor): boolean {
  if (isTeam(actor)) return actor.role === USER_ROLE.master
  return actor.role === USER_ROLE.master || actor.role === USER_ROLE.finance
}

export function canApproveProposal(actor: Actor): boolean {
  return actor.side === SIDE.client && actor.role === USER_ROLE.master
}

export function canPay(actor: Actor): boolean {
  return (
    actor.side === SIDE.client &&
    (actor.role === USER_ROLE.master || actor.role === USER_ROLE.finance)
  )
}

/** The master and the manager of either side follow who has access. */
export function canSeePeople(actor: Actor): boolean {
  return actor.role === USER_ROLE.master || actor.role === USER_ROLE.manager
}

export function canAddPeople(actor: Actor): boolean {
  return actor.role === USER_ROLE.master || (actor.role === USER_ROLE.manager && actor.canAddPeople)
}

/** Profiles and access are the master's alone. */
export function canEditPeople(actor: Actor): boolean {
  return actor.role === USER_ROLE.master
}

export function canManageClients(actor: Actor): boolean {
  return isTeam(actor) && actor.role === USER_ROLE.master
}
