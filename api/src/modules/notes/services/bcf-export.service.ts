import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '@audit';
import { TransactionService } from '@database';
import {
  Actor,
  NOTE_KINDS,
  cameraToBcf,
  sectionToBcf,
  toBcfStatus,
  toBcfType,
} from '@domain';
import type { BcfPlane, NoteView } from '@domain';
import { ProjectAccessService } from '@projects';
import type { NoteResponse } from '../dto/note-response.dto';
import { markupXml, versionXml, viewpointXml } from './bcf-xml';
import type { BcfTopicOut, BcfViewpoint } from './bcf-xml';
import { writeBcfZip } from './bcf-zip';
import { NotesService } from './notes.service';

export interface BcfDownload {
  readonly name: string;
  readonly content: Buffer;
}

function viewpointOf(view: NoteView | null): BcfViewpoint | null {
  if (view === null) {
    return null;
  }
  const camera = view.camera === undefined ? null : cameraToBcf(view.camera);
  const plane = view.section === undefined ? null : sectionToBcf(view.section);
  const planes: BcfPlane[] = plane === null ? [] : [plane];
  const guids = view.guids ?? [];
  return camera === null && planes.length === 0 && guids.length === 0
    ? null
    : { camera, guids, planes };
}

/**
 * Exports the notes of a project as a BCF 2.1 file (spec RF-NOT-03, RN-NOT-11).
 * Only what the person may already see is exported, and only coordinators
 * (the same people who write notes) export.
 */
@Injectable()
export class BcfExportService {
  constructor(
    private readonly notes: NotesService,
    private readonly access: ProjectAccessService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async export(actor: Actor, projectId: string): Promise<BcfDownload> {
    const access = await this.access.load(actor, projectId);
    this.access.require(actor, 'note.write', access);
    const notes = await this.notes.list(actor, projectId);
    const entries: { path: string; text: string }[] = [
      { path: 'bcf.version', text: versionXml() },
    ];
    for (const note of notes) {
      const view = viewpointOf(note.view);
      const viewpoint =
        view === null ? null : { guid: randomUUID(), file: 'viewpoint.bcfv' };
      entries.push({
        path: `${note.id}/markup.bcf`,
        text: markupXml(this.topic(note, viewpoint)),
      });
      if (view !== null && viewpoint !== null) {
        entries.push({
          path: `${note.id}/${viewpoint.file}`,
          text: viewpointXml(viewpoint.guid, view),
        });
      }
    }
    const content = await writeBcfZip(entries);
    await this.transactions.run((manager) =>
      this.audit.record(manager, {
        type: 'note.bcf_exported',
        summary: `BCF exported (${notes.length} notes)`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { projectId, notes: notes.length },
      }),
    );
    return { name: `${projectId}-notes.bcfzip`, content };
  }

  private topic(
    note: NoteResponse,
    viewpoint: { guid: string; file: string } | null,
  ): BcfTopicOut {
    return {
      guid: note.id,
      type: toBcfType(
        NOTE_KINDS.find((kind) => kind === note.kind) ?? 'comment',
      ),
      status: toBcfStatus(note.status),
      index: note.seq,
      title: note.title,
      author: note.authorName,
      date: note.createdAt,
      description: note.body,
      comments: note.replies.map((reply) => ({
        guid: randomUUID(),
        author: reply.authorName,
        date: reply.at,
        text: reply.text,
      })),
      viewpoint,
    };
  }
}
