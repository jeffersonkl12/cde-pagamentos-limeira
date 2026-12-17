import { deadlineWithPauses } from './waiting';
import type { Interval } from './waiting';
import type { BusinessDate } from './business-date';
import type { Side } from './permissions/actor';
import { RULES } from './rules';

export const NOTE_KINDS = ['comment', 'question', 'issue'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export type NoteStatus = 'open' | 'answered' | 'sent' | 'addressed' | 'closed';
/** Whose move it is; `none` once the note is closed (spec 6.4). */
export type NoteTurn = 'limeira' | 'client' | 'none';

/**
 * Allowed origins for each destination, per side (spec 6.4, with the fix of
 * G-06: the client cannot send a note to "address in the next revision").
 */
const TRANSITIONS: Record<
  Side,
  Partial<Record<NoteStatus, readonly NoteStatus[]>>
> = {
  limeira: {
    answered: ['open'],
    sent: ['open'],
    addressed: ['sent'],
    closed: ['open'],
  },
  client: {
    open: ['answered', 'addressed'],
    closed: ['open', 'answered', 'addressed'],
  },
};

export function canTransition(
  side: Side,
  from: NoteStatus,
  to: NoteStatus,
): boolean {
  return TRANSITIONS[side][to]?.includes(from) ?? false;
}

export function noteTurn(status: NoteStatus): NoteTurn {
  switch (status) {
    case 'open':
    case 'sent':
      return 'limeira';
    case 'answered':
    case 'addressed':
      return 'client';
    case 'closed':
      return 'none';
  }
}

/** A note that is not closed blocks the approval of a model stage (spec RN-APR-04). */
export function isNoteBlockingApproval(status: NoteStatus): boolean {
  return status !== 'closed';
}

/** In the executive stage only open or answered notes on sheets block the approval (spec 6.4). */
export function isNoteBlockingExecutive(status: NoteStatus): boolean {
  return status === 'open' || status === 'answered';
}

export interface NoteActions {
  /** The person may act on notes of this project at all. */
  readonly canAct: boolean;
  readonly reply: boolean;
  readonly address: boolean;
  readonly close: boolean;
  /** It is this person's side's turn. */
  readonly yourTurn: boolean;
}

export interface NoteActionFacts {
  readonly status: NoteStatus;
  readonly fromLimeira: boolean;
  /** The actor coordinates the project on their side (or is the Limeira master). */
  readonly isCoordinator: boolean;
  readonly side: Side;
  /** The note still accepts writes: its stage is not approved and the project is active (spec RN-NOT-03, RN-PRJ-07). */
  readonly writable: boolean;
}

/** The action list the server returns with each note (spec RN-NOT-08). */
export function noteActions(facts: NoteActionFacts): NoteActions {
  const allowed = facts.isCoordinator && facts.writable;
  const own = facts.fromLimeira === (facts.side === 'limeira');
  const turn = noteTurn(facts.status);
  return {
    canAct: allowed,
    reply:
      allowed &&
      (facts.side === 'limeira'
        ? canTransition('limeira', facts.status, 'answered')
        : canTransition('client', facts.status, 'open')),
    address:
      allowed &&
      facts.side === 'limeira' &&
      canTransition('limeira', facts.status, 'sent'),
    close: allowed && own && canTransition(facts.side, facts.status, 'closed'),
    yourTurn: turn === facts.side,
  };
}

export interface NoteDeadlineFacts {
  readonly status: NoteStatus;
  readonly fromLimeira: boolean;
  readonly createdOn: BusinessDate;
  /** Day of the last message written by Limeira (the note or a reply). */
  readonly lastLimeiraMessageOn: BusinessDate;
  /** Day of the last message written by the client, if any. */
  readonly lastClientReplyOn: BusinessDate | null;
  /** Day Limeira marked the note "address in the next revision". */
  readonly requestedOn: BusinessDate | null;
  readonly executive: boolean;
}

/** Response time of a note: 2 business days, 5 in the executive stage (spec RN-NOT-07). */
export function noteResponseDays(executive: boolean): number {
  return executive
    ? RULES.noteResponseExecutiveBusinessDays
    : RULES.noteResponseBusinessDays;
}

/**
 * When the party whose turn it is must answer (spec 18.3.2); null when
 * nobody owes an answer. Limeira's deadline moves later with the project's pauses.
 */
export function noteDeadline(
  facts: NoteDeadlineFacts,
  pauses: readonly Interval[],
): BusinessDate | null {
  const days = noteResponseDays(facts.executive);
  if (facts.status === 'answered' && facts.fromLimeira) {
    return deadlineWithPauses(facts.lastLimeiraMessageOn, days, []);
  }
  if (facts.status === 'open' || facts.status === 'sent') {
    const base =
      facts.status === 'sent' && facts.requestedOn !== null
        ? facts.requestedOn
        : [facts.createdOn, facts.lastClientReplyOn ?? facts.createdOn].reduce(
            (latest, day) => (day > latest ? day : latest),
          );
    return deadlineWithPauses(base, days, pauses);
  }
  return null;
}
