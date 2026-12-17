export type Side = 'limeira' | 'client';

/** `manager` is the pt-BR "gerência"; `finance` is "financeiro" (docs/GLOSSARY.md). */
export type Role = 'master' | 'manager' | 'staff' | 'finance';

export const LIMEIRA_ROLES: readonly Role[] = ['master', 'manager', 'staff'];
export const CLIENT_ROLES: readonly Role[] = [
  'master',
  'manager',
  'finance',
  'staff',
];

/** The signed-in person, as the rules see them. Built from the session, never from client input. */
export interface Actor {
  readonly id: string;
  readonly side: Side;
  /** Set exactly when `side` is `client`. */
  readonly clientId: string | null;
  readonly role: Role;
  /** Master-granted permission for a manager to add people (spec 4.2 footnote 1). */
  readonly canAddPeople: boolean;
}

/** The actor's relation to one project, as the use case found it (spec 4.1, "papel no projeto"). */
export interface ProjectContext {
  /** The actor is the Limeira coordinator of the project. */
  readonly limeiraCoordinator: boolean;
  /** The actor's role in the project on the client side; null when not assigned. */
  readonly clientRole: 'coord' | 'ver' | null;
  /** The project has no active Limeira manager, so the master decides replannings (spec 4.2 note 4). */
  readonly noActiveManager: boolean;
  /** The actor proposed the pending replanning: nobody decides their own request. */
  readonly ownRequest: boolean;
}

/**
 * What the action is about. Only the parts a rule needs. Without `project`,
 * a project action answers "could this role ever do it?" (used by the route
 * guard); with it, "may this person do it on this project?".
 */
export interface PermissionTarget {
  readonly clientId?: string | null;
  readonly side?: Side;
  readonly project?: ProjectContext;
}
