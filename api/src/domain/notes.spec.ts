import type { Side } from './permissions/actor';
import {
  canTransition,
  isNoteBlockingApproval,
  isNoteBlockingExecutive,
  noteActions,
  noteDeadline,
  noteTurn,
} from './notes';
import type { NoteStatus } from './notes';

const STATUSES: NoteStatus[] = [
  'open',
  'answered',
  'sent',
  'addressed',
  'closed',
];

describe('note transitions (spec 6.4, RN-NOT-05, G-06)', () => {
  const allowed: [Side, NoteStatus, NoteStatus][] = [
    ['limeira', 'open', 'answered'],
    ['limeira', 'open', 'sent'],
    ['limeira', 'sent', 'addressed'],
    ['limeira', 'open', 'closed'],
    ['client', 'answered', 'open'],
    ['client', 'addressed', 'open'],
    ['client', 'open', 'closed'],
    ['client', 'answered', 'closed'],
    ['client', 'addressed', 'closed'],
  ];

  it('allows exactly the transitions of the table, for every pair of statuses', () => {
    for (const side of ['limeira', 'client'] as const) {
      for (const from of STATUSES) {
        for (const to of STATUSES) {
          const expected = allowed.some(
            ([s, f, t]) => s === side && f === from && t === to,
          );
          expect(canTransition(side, from, to)).toBe(expected);
        }
      }
    }
  });

  it('does not let the client send a note to "address in the next revision" (G-06)', () => {
    for (const from of STATUSES) {
      expect(canTransition('client', from, 'sent')).toBe(false);
    }
  });

  it('never leaves a closed note', () => {
    for (const side of ['limeira', 'client'] as const) {
      for (const to of STATUSES) {
        expect(canTransition(side, 'closed', to)).toBe(false);
      }
    }
  });
});

describe('whose turn it is', () => {
  it.each([
    ['open', 'limeira'],
    ['answered', 'client'],
    ['sent', 'limeira'],
    ['addressed', 'client'],
    ['closed', 'none'],
  ] as const)('%s -> %s', (status, turn) => {
    expect(noteTurn(status)).toBe(turn);
  });

  it('blocks the approval of a model stage until every note is closed, and the executive only on open or answered', () => {
    expect(STATUSES.filter(isNoteBlockingApproval)).toEqual([
      'open',
      'answered',
      'sent',
      'addressed',
    ]);
    expect(STATUSES.filter(isNoteBlockingExecutive)).toEqual([
      'open',
      'answered',
    ]);
  });
});

describe('note actions (RN-NOT-08)', () => {
  const base = { isCoordinator: true, writable: true } as const;

  it('lets the Limeira coordinator reply to, address and close the right notes', () => {
    const open = noteActions({
      ...base,
      side: 'limeira',
      status: 'open',
      fromLimeira: false,
    });
    expect(open).toEqual({
      canAct: true,
      reply: true,
      address: true,
      close: false,
      yourTurn: true,
    });

    const ownOpen = noteActions({
      ...base,
      side: 'limeira',
      status: 'open',
      fromLimeira: true,
    });
    expect(ownOpen.close).toBe(true);
  });

  it('lets the client reply when it is their turn and close only their own notes', () => {
    const answered = noteActions({
      ...base,
      side: 'client',
      status: 'answered',
      fromLimeira: false,
    });
    expect(answered).toEqual({
      canAct: true,
      reply: true,
      address: false,
      close: true,
      yourTurn: true,
    });

    const limeiraNote = noteActions({
      ...base,
      side: 'client',
      status: 'answered',
      fromLimeira: true,
    });
    expect(limeiraNote.close).toBe(false);
    expect(limeiraNote.reply).toBe(true);
  });

  it('allows nothing to people who do not coordinate or when the stage no longer accepts writes', () => {
    const viewer = noteActions({
      ...base,
      isCoordinator: false,
      side: 'client',
      status: 'open',
      fromLimeira: false,
    });
    const frozen = noteActions({
      ...base,
      writable: false,
      side: 'limeira',
      status: 'open',
      fromLimeira: false,
    });

    expect(viewer).toMatchObject({
      canAct: false,
      reply: false,
      address: false,
      close: false,
    });
    expect(frozen).toMatchObject({
      canAct: false,
      reply: false,
      address: false,
      close: false,
    });
  });
});

describe('note deadlines (spec 18.3.2, RN-NOT-07)', () => {
  const facts = {
    fromLimeira: false,
    createdOn: '2027-01-04',
    lastLimeiraMessageOn: '2027-01-04',
    lastClientReplyOn: null,
    requestedOn: null,
    executive: false,
  } as const;

  it('gives Limeira 2 business days for a client note, 5 in the executive stage', () => {
    expect(noteDeadline({ ...facts, status: 'open' }, [])).toBe('2027-01-06');
    expect(
      noteDeadline({ ...facts, status: 'open', executive: true }, []),
    ).toBe('2027-01-11');
  });

  it('counts from the most recent client message', () => {
    expect(
      noteDeadline(
        { ...facts, status: 'open', lastClientReplyOn: '2027-01-07' },
        [],
      ),
    ).toBe('2027-01-11');
  });

  it('counts a note marked "address in the next revision" from the marking day', () => {
    expect(
      noteDeadline({ ...facts, status: 'sent', requestedOn: '2027-01-05' }, []),
    ).toBe('2027-01-07');
  });

  it('gives the client the same time to answer a Limeira question, with no pause shift', () => {
    const question = {
      ...facts,
      status: 'answered',
      fromLimeira: true,
      lastLimeiraMessageOn: '2027-01-08',
    } as const;

    expect(
      noteDeadline(question, [{ from: '2027-01-09', to: '2027-01-20' }]),
    ).toBe('2027-01-12');
  });

  it('moves Limeira deadlines later while the project is paused', () => {
    const pauses = [{ from: '2027-01-05', to: '2027-01-07' }];

    expect(noteDeadline({ ...facts, status: 'open' }, pauses)).toBe(
      '2027-01-08',
    );
  });

  it('has no deadline when nobody owes an answer, or the client owes none on its own note', () => {
    expect(noteDeadline({ ...facts, status: 'closed' }, [])).toBeNull();
    expect(noteDeadline({ ...facts, status: 'answered' }, [])).toBeNull();
    expect(noteDeadline({ ...facts, status: 'addressed' }, [])).toBeNull();
  });
});
