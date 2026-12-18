import { DomainError } from '@common';
import type { Role } from '@domain';

/**
 * The flag that lets a manager add people exists only for managers; for anyone
 * else it would be meaningless and could be abused later (spec 4.2, note 1).
 */
/** Only an active master or staff person can coordinate a project, on either side (spec RN-CAD-05, RN-CAD-06). */
export function mayCoordinate(role: Role, active: boolean): boolean {
  return active && (role === 'master' || role === 'staff');
}

export function refuseMeaninglessFlag(
  role: Role,
  canAddPeople: boolean,
  rule: string,
): void {
  if (canAddPeople && role !== 'manager') {
    throw new DomainError('validation_failed', {
      rule,
      details: { fields: [{ field: 'canAddPeople', rules: ['manager_only'] }] },
    });
  }
}
