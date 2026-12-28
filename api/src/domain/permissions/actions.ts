/**
 * Every action the permission matrix of spec 4.2 talks about, plus the
 * self-service ones. A route declares exactly one of these in `@Authorize()`;
 * `can()` is the only place that decides who may perform it.
 */
export const ACTIONS = [
  // Any signed-in person acting on their own session
  'self.access',
  // Registers
  'client.manage',
  'staff.view',
  'staff.register',
  'staff.manage',
  'designer.manage',
  'clientUser.view',
  'clientUser.register',
  'clientUser.manage',
  'user.invite',
  'profile.update',
  // Commercial
  'proposalRequest.submit',
  'proposalRequest.view',
  'proposalRequest.respond',
  'proposal.view',
  'proposal.manage',
  'proposal.approve',
  'contract.manage',
  'contract.sign',
  'payment.manage',
  'receipt.submit',
  // Projects
  'project.start',
  'project.cancel',
  'project.view',
  'coordination.limeira.change',
  'coordination.client.change',
  'delivery.publish',
  'replanning.propose',
  'replanning.decide',
  'replanning.acknowledge',
  'note.write',
  'stage.approve',
  'document.write',
  'document.confer',
  'file.upload',
  'file.read',
  // Cross-cutting
  'amount.view',
  'audit.view',
  'health.deep',
] as const;

export type Action = (typeof ACTIONS)[number];
