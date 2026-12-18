import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor, Clock, canTransition, isModelPhase } from '@domain';
import type { NoteStatus } from '@domain';
import { PhasesService } from '@stages';
import type { PhaseState } from '@stages';
import {
  PaymentStateService,
  ProjectAccess,
  ProjectAccessService,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import { CreateNoteDto, ReplyNoteDto } from '../dto/note-requests.dto';
import { NoteResponse } from '../dto/note-response.dto';
import {
  NOTE_COLUMNS,
  NoteRow,
  NotesQueryService,
  ReplyRow,
} from './notes-query.service';

const SEQ_DIGITS = 4;

/** Where an imported note came from (spec RN-NOT-11). */
export interface NoteOrigin {
  readonly author: string;
  readonly date: string | null;
  readonly file: string;
}

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

/** Notes of a project: create, reply, address in the next revision and close (spec 6.4, RN-NOT-*). */
@Injectable()
export class NotesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly payments: PaymentStateService,
    private readonly query: NotesQueryService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async list(actor: Actor, projectId: string): Promise<NoteResponse[]> {
    const access = await this.access.load(actor, projectId);
    const manager = this.dataSource.manager;
    const states = await this.phases.states(manager, access.project);
    const pauses = await this.payments.pauses(
      manager,
      access.project.proposalId,
      this.clock.today(),
    );
    return this.query.list(
      manager,
      actor,
      access,
      pauses,
      (phase) =>
        states[phase].status !== 'approved' &&
        states[phase].status !== 'unavailable',
    );
  }

  create(
    actor: Actor,
    projectId: string,
    input: CreateNoteDto,
  ): Promise<NoteResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'note.write', access);
      this.access.requireActive(access.project);
      const id = await this.insert(manager, actor, access, input, null);
      return this.one(manager, actor, access, id);
    });
  }

  /**
   * Writes one note inside the caller's transaction, with the project already
   * locked. A BCF import calls it once per topic, so a file that fails halfway
   * creates nothing (spec RN-NOT-02, RN-NOT-03, RN-NOT-11).
   */
  async insert(
    manager: EntityManager,
    actor: Actor,
    access: ProjectAccess,
    input: CreateNoteDto,
    origin: NoteOrigin | null,
  ): Promise<string> {
    const projectId = access.project.id;
    const status = this.initialStatus(actor, input);
    this.requireShape(input);
    this.phases.requireOpen(
      await this.phases.state(manager, access.project, input.phase),
    );
    const target = await this.target(manager, projectId, input);
    const author: { name: string }[] = await manager.query(
      `SELECT name FROM users WHERE id = $1`,
      [actor.id],
    );
    const next: { seq: number }[] = await manager.query(
      `SELECT coalesce(max(seq), 0) + 1 AS seq FROM notes WHERE project_id = $1`,
      [projectId],
    );
    const seq = next[0]?.seq ?? 1;
    const code = `${projectId}-${String(seq).padStart(SEQ_DIGITS, '0')}`;
    const created: { id: string }[] = await manager.query(
      `INSERT INTO notes (project_id, seq, code, kind, title, body, author_id, author_name, from_limeira,
                          status, phase, revision_code, sheet_code, sheet_title, view, origin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16::jsonb) RETURNING id`,
      [
        projectId,
        seq,
        code,
        input.kind,
        input.title,
        input.body,
        actor.id,
        author[0]?.name ?? '',
        actor.side === 'limeira',
        status,
        input.phase,
        target.revisionCode,
        target.sheetCode,
        target.sheetTitle,
        input.view === undefined ? null : JSON.stringify(input.view),
        origin === null ? null : JSON.stringify(origin),
      ],
    );
    const id = created[0]?.id ?? '';
    await this.projectLog.record(
      manager,
      projectId,
      actor,
      'note',
      `Note ${code} created`,
    );
    await this.audit.record(manager, {
      type: 'note.created',
      summary: `Note ${code} created`,
      entity: 'note',
      entityId: id,
      clientId: access.project.clientId,
      details: { projectId, phase: input.phase },
    });
    await this.notify(manager, access, status, 'note_created', code);
    return id;
  }

  reply(
    actor: Actor,
    noteId: string,
    input: ReplyNoteDto,
  ): Promise<NoteResponse> {
    return this.write(actor, noteId, async (manager, access, note) => {
      const to: NoteStatus = actor.side === 'limeira' ? 'answered' : 'open';
      this.requireTransition(actor, note.status, to);
      const ord = await this.nextReplyOrder(manager, note.id);
      const author: { name: string }[] = await manager.query(
        `SELECT name FROM users WHERE id = $1`,
        [actor.id],
      );
      await manager.query(
        `INSERT INTO note_replies (note_id, ord, author_id, author_name, text, side) VALUES ($1, $2, $3, $4, $5, $6)`,
        [note.id, ord, actor.id, author[0]?.name ?? '', input.text, actor.side],
      );
      await manager.query(`UPDATE notes SET status = $2 WHERE id = $1`, [
        note.id,
        to,
      ]);
      await this.projectLog.record(
        manager,
        access.project.id,
        actor,
        'note',
        `Reply on note ${note.code}`,
      );
      await this.notify(manager, access, to, 'note_replied', note.code);
      return 'note.replied';
    });
  }

  /** Limeira marks the note "address in the next revision" (spec 6.4). */
  address(actor: Actor, noteId: string): Promise<NoteResponse> {
    return this.write(actor, noteId, async (manager, access, note) => {
      if (actor.side !== 'limeira') {
        throw new DomainError('forbidden');
      }
      this.requireTransition(actor, note.status, 'sent');
      await manager.query(
        `UPDATE notes SET status = 'sent', requested_at = $2 WHERE id = $1`,
        [note.id, this.clock.now()],
      );
      await this.projectLog.record(
        manager,
        access.project.id,
        actor,
        'note',
        `Note ${note.code} to be addressed in the next revision`,
      );
      return 'note.addressed';
    });
  }

  /** Each side closes its own notes (spec RN-NOT-06). */
  close(actor: Actor, noteId: string): Promise<NoteResponse> {
    return this.write(actor, noteId, async (manager, access, note) => {
      if (note.from_limeira !== (actor.side === 'limeira')) {
        throw new DomainError('forbidden', { rule: 'RN-NOT-06' });
      }
      this.requireTransition(actor, note.status, 'closed');
      await manager.query(
        `UPDATE notes SET status = 'closed', closed_at = $3, closed_by = $2 WHERE id = $1`,
        [note.id, actor.id, this.clock.now()],
      );
      await this.projectLog.record(
        manager,
        access.project.id,
        actor,
        'note',
        `Note ${note.code} closed`,
      );
      return 'note.closed';
    });
  }

  /**
   * Runs a command on one note: the project row is locked first, so writes of
   * both sides to the same project happen one after the other and each sees the
   * other's result (spec T-CONC-05).
   */
  private write(
    actor: Actor,
    noteId: string,
    command: (
      manager: EntityManager,
      access: ProjectAccess,
      note: NoteRow,
    ) => Promise<string>,
  ): Promise<NoteResponse> {
    return this.transactions.run(async (manager) => {
      const projectId = await this.projectOf(manager, noteId);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'note.write', access);
      this.access.requireActive(access.project);
      const note = await this.lockNote(manager, noteId);
      this.phases.requireOpen(
        await this.phases.state(manager, access.project, note.phase),
      );
      const type = await command(manager, access, note);
      await this.audit.record(manager, {
        type,
        summary: `${type} ${note.code}`,
        entity: 'note',
        entityId: note.id,
        clientId: access.project.clientId,
        details: { projectId },
      });
      return this.one(manager, actor, access, noteId);
    });
  }

  private requireTransition(
    actor: Actor,
    from: NoteStatus,
    to: NoteStatus,
  ): void {
    if (!canTransition(actor.side, from, to)) {
      throw new DomainError('conflict', { rule: 'RN-NOT-05' });
    }
  }

  private initialStatus(actor: Actor, input: CreateNoteDto): NoteStatus {
    if (actor.side === 'client') {
      if (input.status !== undefined && input.status !== 'open') {
        throw invalid('status', 'client_notes_start_open');
      }
      return 'open';
    }
    return input.status ?? 'answered';
  }

  /** A sheet belongs to the executive stage only (spec RN-NOT-03). */
  private requireShape(input: CreateNoteDto): void {
    if (isModelPhase(input.phase) && input.sheetCode !== undefined) {
      throw invalid('sheetCode', 'only_in_the_executive_stage');
    }
    if (!isModelPhase(input.phase) && input.sheetCode === undefined) {
      throw invalid('sheetCode', 'required_in_the_executive_stage');
    }
  }

  /** Where the note lands: the latest shared revision of a model stage, or a sheet of a set under analysis (spec RN-NOT-03). */
  private async target(
    manager: EntityManager,
    projectId: string,
    input: CreateNoteDto,
  ): Promise<{
    revisionCode: string | null;
    sheetCode: string | null;
    sheetTitle: string | null;
  }> {
    if (isModelPhase(input.phase)) {
      if (input.sheetCode !== undefined) {
        throw invalid('sheetCode', 'only_in_the_executive_stage');
      }
      const latest: { code: string }[] = await manager.query(
        `SELECT code FROM model_revisions
          WHERE project_id = $1 AND phase = $2 AND state = 'shared'
          ORDER BY created_at DESC, code DESC LIMIT 1`,
        [projectId, input.phase],
      );
      const code = latest[0]?.code;
      if (code === undefined) {
        throw new DomainError('conflict', { rule: 'RN-NOT-03' });
      }
      return { revisionCode: code, sheetCode: null, sheetTitle: null };
    }
    if (input.sheetCode === undefined) {
      throw invalid('sheetCode', 'required_in_the_executive_stage');
    }
    const sheet: { title: string }[] = await manager.query(
      `SELECT s.title FROM sheets s JOIN sheet_sets ss ON ss.id = s.set_id
        WHERE ss.project_id = $1 AND s.code = $2 AND ss.state = 'S3'
          AND ss.rev = (SELECT max(rev) FROM sheet_sets WHERE project_id = ss.project_id AND discipline = ss.discipline)`,
      [projectId, input.sheetCode],
    );
    const title = sheet[0]?.title;
    if (title === undefined) {
      throw new DomainError('conflict', { rule: 'RN-NOT-03' });
    }
    return {
      revisionCode: null,
      sheetCode: input.sheetCode,
      sheetTitle: title,
    };
  }

  private async notify(
    manager: EntityManager,
    access: ProjectAccess,
    status: NoteStatus,
    event: string,
    code: string,
  ): Promise<void> {
    if (status === 'open' || status === 'sent') {
      await this.notifier.toLimeira(manager, access.project, event, { code });
    } else {
      await this.notifier.toClient(manager, access.project, event, { code });
    }
  }

  private async nextReplyOrder(
    manager: EntityManager,
    noteId: string,
  ): Promise<number> {
    const rows: { ord: number }[] = await manager.query(
      `SELECT coalesce(max(ord), 0) + 1 AS ord FROM note_replies WHERE note_id = $1`,
      [noteId],
    );
    return rows[0]?.ord ?? 1;
  }

  private async projectOf(
    manager: EntityManager,
    noteId: string,
  ): Promise<string> {
    const rows: { project_id: string }[] = await manager.query(
      `SELECT project_id FROM notes WHERE id = $1`,
      [noteId],
    );
    const id = rows[0]?.project_id;
    if (id === undefined) {
      throw new DomainError('not_found');
    }
    return id;
  }

  private async lockNote(
    manager: EntityManager,
    noteId: string,
  ): Promise<NoteRow> {
    const rows: NoteRow[] = await manager.query(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE id = $1 FOR UPDATE`,
      [noteId],
    );
    const note = rows[0];
    if (note === undefined) {
      throw new DomainError('not_found');
    }
    return note;
  }

  private async one(
    manager: EntityManager,
    actor: Actor,
    access: ProjectAccess,
    noteId: string,
  ): Promise<NoteResponse> {
    const rows: NoteRow[] = await manager.query(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE id = $1`,
      [noteId],
    );
    const note = rows[0];
    if (note === undefined) {
      throw new DomainError('not_found');
    }
    const replies: ReplyRow[] = await manager.query(
      `SELECT note_id, ord, author_id, author_name, at, text, side FROM note_replies WHERE note_id = $1 ORDER BY ord`,
      [noteId],
    );
    const state: PhaseState = await this.phases.state(
      manager,
      access.project,
      note.phase,
    );
    const pauses = await this.payments.pauses(
      manager,
      access.project.proposalId,
      this.clock.today(),
    );
    return this.query.present(
      actor,
      access.project,
      access,
      note,
      replies,
      pauses,
      state.status !== 'approved' && state.status !== 'unavailable',
    );
  }
}
