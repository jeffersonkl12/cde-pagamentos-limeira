import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  Actor,
  noteActions,
  noteDeadline,
  noteTurn,
  toBusinessDate,
} from '@domain';
import type { Interval, NoteStatus, NoteView } from '@domain';
import { ProjectAccess, ProjectEntity } from '@projects';
import {
  NoteOriginResponse,
  NoteReplyResponse,
  NoteResponse,
} from '../dto/note-response.dto';

export interface NoteRow {
  id: string;
  seq: number;
  code: string;
  kind: string;
  title: string;
  body: string;
  author_id: string;
  author_name: string;
  created_at: Date;
  from_limeira: boolean;
  status: NoteStatus;
  phase: 'conceptual' | 'basic' | 'executive';
  revision_code: string | null;
  sheet_code: string | null;
  sheet_title: string | null;
  requested_at: Date | null;
  addressed_in_revision: string | null;
  closed_at: Date | null;
  view: NoteView | null;
  origin: { author: string; date: string | null; file: string } | null;
}

export interface ReplyRow {
  note_id: string;
  ord: number;
  author_id: string;
  author_name: string;
  at: Date;
  text: string;
  side: 'limeira' | 'client';
}

export const NOTE_COLUMNS = `id, seq, code, kind, title, body, author_id, author_name, created_at, from_limeira,
  status, phase, revision_code, sheet_code, sheet_title, requested_at, addressed_in_revision, closed_at, view, origin`;

/** Builds the notes the way the person sees them, with their actions and deadline computed on the server (spec RN-NOT-08). */
@Injectable()
export class NotesQueryService {
  async list(
    manager: EntityManager,
    actor: Actor,
    access: ProjectAccess,
    pauses: readonly Interval[],
    writable: (phase: NoteRow['phase']) => boolean,
  ): Promise<NoteResponse[]> {
    const rows: NoteRow[] = await manager.query(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE project_id = $1 ORDER BY seq`,
      [access.project.id],
    );
    const replies: ReplyRow[] = await manager.query(
      `SELECT r.note_id, r.ord, r.author_id, r.author_name, r.at, r.text, r.side
         FROM note_replies r JOIN notes n ON n.id = r.note_id
        WHERE n.project_id = $1 ORDER BY r.note_id, r.ord`,
      [access.project.id],
    );
    return rows.map((row) =>
      this.present(
        actor,
        access.project,
        access,
        row,
        replies.filter((reply) => reply.note_id === row.id),
        pauses,
        writable(row.phase),
      ),
    );
  }

  present(
    actor: Actor,
    project: ProjectEntity,
    access: ProjectAccess,
    row: NoteRow,
    replies: readonly ReplyRow[],
    pauses: readonly Interval[],
    writable: boolean,
  ): NoteResponse {
    // The Limeira master acts as coordinator of every project (spec RN-NOT-02).
    const coordinator =
      actor.side === 'limeira'
        ? access.context.limeiraCoordinator || actor.role === 'master'
        : access.context.clientRole === 'coord';
    const response = new NoteResponse();
    response.id = row.id;
    response.code = row.code;
    response.seq = row.seq;
    response.kind = row.kind;
    response.title = row.title;
    response.body = row.body;
    response.authorId = row.author_id;
    response.authorName = row.author_name;
    response.createdAt = row.created_at.toISOString();
    response.fromLimeira = row.from_limeira;
    response.status = row.status;
    response.turn = noteTurn(row.status);
    response.phase = row.phase;
    response.revisionCode = row.revision_code;
    response.sheetCode = row.sheet_code;
    response.sheetTitle = row.sheet_title;
    response.requestedAt = row.requested_at?.toISOString() ?? null;
    response.addressedInRevision = row.addressed_in_revision;
    response.closedAt = row.closed_at?.toISOString() ?? null;
    response.view = row.view;
    if (row.origin === null) {
      response.origin = null;
    } else {
      const origin = new NoteOriginResponse();
      origin.author = row.origin.author;
      origin.date = row.origin.date;
      origin.file = row.origin.file;
      response.origin = origin;
    }
    response.actions = noteActions({
      status: row.status,
      fromLimeira: row.from_limeira,
      isCoordinator:
        coordinator && project.cancelled === null && project.archived === null,
      side: actor.side,
      writable,
    });
    response.deadline = this.deadline(row, replies, pauses);
    response.replies = replies.map((reply) => {
      const item = new NoteReplyResponse();
      item.ord = reply.ord;
      item.authorId = reply.author_id;
      item.authorName = reply.author_name;
      item.at = reply.at.toISOString();
      item.text = reply.text;
      item.side = reply.side;
      return item;
    });
    return response;
  }

  private deadline(
    row: NoteRow,
    replies: readonly ReplyRow[],
    pauses: readonly Interval[],
  ): string | null {
    const day = (instant: Date): string => toBusinessDate(instant);
    const created = day(row.created_at);
    const limeiraSide = replies.filter((reply) => reply.side === 'limeira');
    const clientSide = replies.filter((reply) => reply.side === 'client');
    const lastLimeira = limeiraSide[limeiraSide.length - 1];
    const lastClient = clientSide[clientSide.length - 1];
    return noteDeadline(
      {
        status: row.status,
        fromLimeira: row.from_limeira,
        createdOn: created,
        lastLimeiraMessageOn:
          lastLimeira === undefined ? created : day(lastLimeira.at),
        lastClientReplyOn: lastClient === undefined ? null : day(lastClient.at),
        requestedOn: row.requested_at === null ? null : day(row.requested_at),
        executive: row.phase === 'executive',
      },
      pauses,
    );
  }
}
