import type { Action } from './actions';
import type { Actor, PermissionTarget } from './actor';

const isLimeiraMaster = (actor: Actor): boolean =>
  actor.side === 'limeira' && actor.role === 'master';

const isClientMaster = (actor: Actor): boolean =>
  actor.side === 'client' && actor.role === 'master';

const isClientMasterOrFinance = (actor: Actor): boolean =>
  actor.side === 'client' &&
  (actor.role === 'master' || actor.role === 'finance');

/** Whether the person may see records of this client at all: Limeira anywhere, a client person only their own. */
export const reaches = (actor: Actor, clientId: string): boolean =>
  actor.side === 'limeira' || actor.clientId === clientId;

/** The Limeira master is the implicit coordinator of every project (spec 4.2 note 3). */
const isLimeiraCoordinator = (
  actor: Actor,
  target: PermissionTarget,
): boolean =>
  isLimeiraMaster(actor) ||
  (actor.side === 'limeira' &&
    actor.role === 'staff' &&
    (target.project?.limeiraCoordinator ?? true));

/** Only a client master or staff person can coordinate, and only when assigned as `coord` (spec RN-CAD-06). */
const isClientCoordinator = (actor: Actor, target: PermissionTarget): boolean =>
  actor.side === 'client' &&
  (actor.role === 'master' || actor.role === 'staff') &&
  (target.project === undefined || target.project.clientRole === 'coord');

const sameClient = (actor: Actor, target: PermissionTarget): boolean =>
  actor.side === 'client' &&
  actor.clientId !== null &&
  actor.clientId === target.clientId;

/** The people (not the amounts) a master or an authorized manager may add. */
function canRegisterPeople(actor: Actor, target: PermissionTarget): boolean {
  if (isLimeiraMaster(actor)) {
    return true;
  }
  if (!sameClient(actor, target)) {
    return false;
  }
  return (
    actor.role === 'master' || (actor.role === 'manager' && actor.canAddPeople)
  );
}

/**
 * The permission matrix of spec section 4.2, as one function (spec 4.2 note,
 * SEG-07). It answers "may this person perform this kind of action?". Whether
 * the specific record is visible to them is checked by the use case, which
 * answers 404 when it is not.
 *
 * Deny by default: an action with no rule below is refused. Actions that need
 * project context (coordinator of the project, assigned people) are denied
 * here until the project module provides that context.
 */
export function can(
  actor: Actor,
  action: Action,
  target: PermissionTarget = {},
): boolean {
  switch (action) {
    case 'self.access':
      return true;

    case 'client.manage':
    case 'designer.manage':
    case 'audit.view':
    case 'health.deep':
      return isLimeiraMaster(actor);

    // The team and the designers; the manager reads them, only the master changes (S-86).
    case 'staff.view':
      return (
        isLimeiraMaster(actor) ||
        (actor.side === 'limeira' && actor.role === 'manager')
      );

    case 'staff.manage':
      return isLimeiraMaster(actor);

    case 'staff.register':
      return (
        isLimeiraMaster(actor) ||
        (actor.side === 'limeira' &&
          actor.role === 'manager' &&
          actor.canAddPeople)
      );

    // The manager follows the company read-only, its people included (S-86).
    case 'clientUser.view':
      return (
        isLimeiraMaster(actor) ||
        (sameClient(actor, target) &&
          (actor.role === 'master' || actor.role === 'manager'))
      );

    case 'clientUser.register':
      return canRegisterPeople(actor, target);

    case 'clientUser.manage':
      return (
        isLimeiraMaster(actor) ||
        (isClientMaster(actor) && sameClient(actor, target))
      );

    case 'user.invite':
      if (isLimeiraMaster(actor)) {
        return true;
      }
      return isClientMaster(actor) && sameClient(actor, target);

    case 'profile.update':
      return true;

    case 'proposalRequest.submit':
    case 'receipt.submit':
      return isClientMasterOrFinance(actor);

    case 'proposalRequest.view':
    case 'proposal.view':
    case 'amount.view':
      return isLimeiraMaster(actor) || isClientMasterOrFinance(actor);

    case 'proposalRequest.respond':
    case 'proposal.manage':
    case 'contract.manage':
    case 'payment.manage':
      return isLimeiraMaster(actor);

    case 'proposal.approve':
    case 'contract.sign':
      return isClientMaster(actor);

    case 'project.start':
    case 'project.cancel':
    case 'coordination.limeira.change':
      return isLimeiraMaster(actor);

    case 'coordination.client.change':
      return isClientMaster(actor);

    case 'project.view':
      if (actor.side === 'limeira') {
        return true;
      }
      // Staff see only the projects they are assigned to; the others see all of the company (spec RN-VIS-03, D-02).
      return (
        actor.role !== 'staff' ||
        target.project === undefined ||
        target.project.clientRole !== null
      );

    case 'delivery.publish':
    case 'replanning.propose':
      return isLimeiraCoordinator(actor, target);

    case 'replanning.decide':
      if (target.project?.ownRequest === true) {
        return false;
      }
      return (
        (actor.side === 'limeira' && actor.role === 'manager') ||
        (isLimeiraMaster(actor) && (target.project?.noActiveManager ?? true))
      );

    case 'replanning.acknowledge':
      return isClientMaster(actor) || isClientCoordinator(actor, target);

    case 'note.write':
      return (
        isLimeiraCoordinator(actor, target) ||
        isClientCoordinator(actor, target)
      );

    case 'stage.approve':
      return isClientCoordinator(actor, target);

    case 'document.write':
      return (
        isLimeiraCoordinator(actor, target) ||
        isClientCoordinator(actor, target)
      );

    case 'document.confer':
      return isLimeiraCoordinator(actor, target);

    // Whoever may send something in some role; the use case checks the purpose and the object.
    case 'file.upload':
      return (
        actor.role === 'master' ||
        actor.role === 'staff' ||
        (actor.side === 'client' && actor.role === 'finance')
      );

    // Any signed-in person may ask; the use case answers 404 when the file is not theirs to see.
    case 'file.read':
      return true;

    default:
      return false;
  }
}
