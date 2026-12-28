import { ACTIONS, Action } from './actions';
import type {
  Actor,
  PermissionTarget,
  ProjectContext,
  Role,
  Side,
} from './actor';
import { can, reaches } from './can';

function actor(
  side: Side,
  role: Role,
  canAddPeople = false,
  clientId = 'c1',
): Actor {
  return {
    id: `${side}-${role}`,
    side,
    clientId: side === 'client' ? clientId : null,
    role,
    canAddPeople,
  };
}

const LM = actor('limeira', 'master');
const LG = actor('limeira', 'manager');
const LG_ADDS = actor('limeira', 'manager', true);
const LS = actor('limeira', 'staff');
const CM = actor('client', 'master');
const CM_OTHER = actor('client', 'master', false, 'c2');
const CG = actor('client', 'manager');
const CG_ADDS = actor('client', 'manager', true);
const CF = actor('client', 'finance');
const CS = actor('client', 'staff');

const ALL_ACTORS: [string, Actor][] = [
  ['L-Master', LM],
  ['L-Manager', LG],
  ['L-Manager (may add)', LG_ADDS],
  ['L-Staff', LS],
  ['C-Master', CM],
  ['C-Master (other client)', CM_OTHER],
  ['C-Manager', CG],
  ['C-Manager (may add)', CG_ADDS],
  ['C-Finance', CF],
  ['C-Staff', CS],
];

const OWN_CLIENT: PermissionTarget = { clientId: 'c1' };

/** T-PERM: who may do each action (spec 4.2). Every row lists exactly the allowed actors. */
const MATRIX: [Action, PermissionTarget, Actor[]][] = [
  ['self.access', {}, ALL_ACTORS.map(([, a]) => a)],
  ['client.manage', {}, [LM]],
  ['designer.manage', {}, [LM]],
  ['staff.view', {}, [LM, LG, LG_ADDS]],
  ['staff.register', {}, [LM, LG_ADDS]],
  ['staff.manage', {}, [LM]],
  ['clientUser.view', OWN_CLIENT, [LM, CM, CG, CG_ADDS]],
  ['clientUser.register', OWN_CLIENT, [LM, CM, CG_ADDS]],
  ['clientUser.manage', OWN_CLIENT, [LM, CM]],
  ['user.invite', OWN_CLIENT, [LM, CM]],
  ['user.invite', { side: 'limeira' }, [LM]],
  ['profile.update', {}, ALL_ACTORS.map(([, a]) => a)],
  ['proposalRequest.submit', OWN_CLIENT, [CM, CM_OTHER, CF]],
  ['proposalRequest.view', OWN_CLIENT, [LM, CM, CM_OTHER, CF]],
  ['proposalRequest.respond', {}, [LM]],
  ['proposal.manage', {}, [LM]],
  ['proposal.approve', OWN_CLIENT, [CM, CM_OTHER]],
  ['contract.manage', {}, [LM]],
  ['contract.sign', OWN_CLIENT, [CM, CM_OTHER]],
  ['payment.manage', {}, [LM]],
  ['receipt.submit', OWN_CLIENT, [CM, CM_OTHER, CF]],
  ['proposal.view', OWN_CLIENT, [LM, CM, CM_OTHER, CF]],
  ['amount.view', OWN_CLIENT, [LM, CM, CM_OTHER, CF]],
  ['audit.view', {}, [LM]],
  ['health.deep', {}, [LM]],
  // Project actions without project context: "could this role ever do it?"
  ['project.start', {}, [LM]],
  ['project.cancel', {}, [LM]],
  ['coordination.limeira.change', {}, [LM]],
  ['coordination.client.change', OWN_CLIENT, [CM, CM_OTHER]],
  [
    'project.view',
    {},
    [LM, LG, LG_ADDS, LS, CM, CM_OTHER, CG, CG_ADDS, CF, CS],
  ],
  ['delivery.publish', {}, [LM, LS]],
  ['replanning.propose', {}, [LM, LS]],
  ['replanning.decide', {}, [LM, LG, LG_ADDS]],
  ['replanning.acknowledge', {}, [CM, CM_OTHER, CS]],
  ['note.write', {}, [LM, LS, CM, CM_OTHER, CS]],
  ['stage.approve', {}, [CM, CM_OTHER, CS]],
  ['document.write', {}, [LM, LS, CM, CM_OTHER, CS]],
  ['document.confer', {}, [LM, LS]],
  ['file.upload', {}, [LM, LS, CM, CM_OTHER, CF, CS]],
  ['file.read', {}, ALL_ACTORS.map(([, a]) => a)],
];

describe('can() permission matrix (T-PERM)', () => {
  it.each(MATRIX)('%s %j', (action, target, allowed) => {
    for (const [label, subject] of ALL_ACTORS) {
      expect({ who: label, allowed: can(subject, action, target) }).toEqual({
        who: label,
        allowed: allowed.includes(subject),
      });
    }
  });

  it('keeps a client from acting on another client (IDOR guard)', () => {
    expect(can(CM_OTHER, 'clientUser.register', OWN_CLIENT)).toBe(false);
    expect(can(CM_OTHER, 'user.invite', OWN_CLIENT)).toBe(false);
  });

  it('denies every action that has no rule yet (deny by default)', () => {
    const covered = new Set(MATRIX.map(([action]) => action));
    const unruled = ACTIONS.filter((action) => !covered.has(action));

    for (const action of unruled) {
      for (const [, subject] of ALL_ACTORS) {
        expect({ action, allowed: can(subject, action, OWN_CLIENT) }).toEqual({
          action,
          allowed: false,
        });
      }
    }
  });
});

describe('reaches()', () => {
  it('lets Limeira see any client and a client person only their own', () => {
    expect(reaches(LM, 'c1')).toBe(true);
    expect(reaches(LS, 'c2')).toBe(true);
    expect(reaches(CM, 'c1')).toBe(true);
    expect(reaches(CM, 'c2')).toBe(false);
    expect(reaches(CM_OTHER, 'c1')).toBe(false);
  });
});

describe('project actions with project context (T-PERM, spec 4.2)', () => {
  const project = (
    overrides: Partial<ProjectContext> = {},
  ): PermissionTarget => ({
    clientId: 'c1',
    project: {
      limeiraCoordinator: false,
      clientRole: null,
      noActiveManager: false,
      ownRequest: false,
      ...overrides,
    },
  });

  it('lets the Limeira staff publish, propose and write notes only on projects they coordinate', () => {
    for (const action of [
      'delivery.publish',
      'replanning.propose',
      'note.write',
      'document.write',
      'document.confer',
    ] as const) {
      expect(can(LS, action, project())).toBe(false);
      expect(can(LS, action, project({ limeiraCoordinator: true }))).toBe(true);
      expect(can(LM, action, project())).toBe(true);
      expect(can(LG, action, project({ limeiraCoordinator: true }))).toBe(
        false,
      );
    }
  });

  it('lets a client master or staff person approve and write notes only as the assigned coordinator (RN-CAD-06, RN-NOT-02)', () => {
    for (const action of [
      'stage.approve',
      'note.write',
      'document.write',
    ] as const) {
      expect(can(CM, action, project({ clientRole: 'coord' }))).toBe(true);
      expect(can(CM, action, project({ clientRole: 'ver' }))).toBe(false);
      expect(can(CM, action, project())).toBe(false);
      expect(can(CS, action, project({ clientRole: 'coord' }))).toBe(true);
      expect(can(CS, action, project({ clientRole: 'ver' }))).toBe(false);
      expect(can(CG, action, project({ clientRole: 'coord' }))).toBe(false);
      expect(can(CF, action, project({ clientRole: 'coord' }))).toBe(false);
    }
  });

  it('shows a project to client staff only when assigned, and to the other client roles always (RN-VIS-03)', () => {
    expect(can(CS, 'project.view', project())).toBe(false);
    expect(can(CS, 'project.view', project({ clientRole: 'ver' }))).toBe(true);
    expect(can(CG, 'project.view', project())).toBe(true);
    expect(can(CF, 'project.view', project())).toBe(true);
    expect(can(LS, 'project.view', project())).toBe(true);
  });

  it('lets the manager decide replannings, and the master only without a manager and never their own (RN-PRJ-03)', () => {
    expect(can(LG, 'replanning.decide', project())).toBe(true);
    expect(can(LM, 'replanning.decide', project())).toBe(false);
    expect(
      can(LM, 'replanning.decide', project({ noActiveManager: true })),
    ).toBe(true);
    expect(
      can(
        LM,
        'replanning.decide',
        project({ noActiveManager: true, ownRequest: true }),
      ),
    ).toBe(false);
    expect(can(LG, 'replanning.decide', project({ ownRequest: true }))).toBe(
      false,
    );
    expect(
      can(LS, 'replanning.decide', project({ noActiveManager: true })),
    ).toBe(false);
  });

  it('lets the client master or the assigned coordinator acknowledge a replanning', () => {
    expect(can(CM, 'replanning.acknowledge', project())).toBe(true);
    expect(
      can(CS, 'replanning.acknowledge', project({ clientRole: 'coord' })),
    ).toBe(true);
    expect(
      can(CS, 'replanning.acknowledge', project({ clientRole: 'ver' })),
    ).toBe(false);
    expect(
      can(CG, 'replanning.acknowledge', project({ clientRole: 'coord' })),
    ).toBe(false);
  });
});
