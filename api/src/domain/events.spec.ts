import { isRelayedEvent } from './events';

describe('isRelayedEvent', () => {
  it('keeps access and download events in the audit trail only', () => {
    for (const type of [
      'login',
      'login.failed',
      'file.downloaded',
      'project.folder',
      'job.run',
    ]) {
      expect(isRelayedEvent(type)).toBe(false);
    }
  });

  it('relays the events that someone has to be told about', () => {
    for (const type of [
      'proposal.approved',
      'installment.released',
      'project.phase_approved',
      'note.created',
    ]) {
      expect(isRelayedEvent(type)).toBe(true);
    }
  });
});
