import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';
import {
  Action,
  Actor,
  Discipline,
  FilePurpose,
  PLAN_DISCIPLINES,
  can,
} from '@domain';
import { ProjectAccessService } from '@projects';

/** Where an upload belongs and what its name must satisfy. */
export interface UploadScope {
  readonly clientId: string;
  readonly projectId: string | null;
  readonly proposalId: string | null;
  /** Sheet names must follow the standard for this project (spec RN-DOC-05). */
  readonly sheetRules: {
    readonly projectId: string;
    readonly disciplines: readonly Discipline[];
  } | null;
}

const PROJECT_ACTION: Partial<Record<FilePurpose, Action>> = {
  model: 'delivery.publish',
  sheet: 'delivery.publish',
  document: 'document.write',
  thumbnail: 'delivery.publish',
  bcf: 'note.write',
};

const PROPOSAL_ACTION: Partial<Record<FilePurpose, Action>> = {
  receipt: 'receipt.submit',
  contract: 'contract.manage',
  proposal_html: 'proposal.manage',
};

/**
 * Who may send which kind of file, and to what (spec RN-DOC-02). Limeira sends
 * models and sheets as coordinator; either coordinator sends project documents;
 * the client master or finance sends receipts. Nobody sends to a cancelled or
 * archived project. Whatever the person cannot see is "not found".
 */
@Injectable()
export class UploadPolicy {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projects: ProjectAccessService,
  ) {}

  async authorize(
    actor: Actor,
    purpose: FilePurpose,
    projectId: string | undefined,
    proposalId: string | undefined,
  ): Promise<UploadScope> {
    const projectAction = PROJECT_ACTION[purpose];
    if (projectAction !== undefined) {
      return this.forProject(
        actor,
        purpose,
        projectAction,
        projectId,
        proposalId,
      );
    }
    return this.forProposal(actor, purpose, projectId, proposalId);
  }

  private async forProject(
    actor: Actor,
    purpose: FilePurpose,
    action: Action,
    projectId: string | undefined,
    proposalId: string | undefined,
  ): Promise<UploadScope> {
    if (projectId === undefined || proposalId !== undefined) {
      throw this.invalid('projectId');
    }
    const access = await this.projects.load(actor, projectId);
    this.projects.require(actor, action, access);
    this.projects.requireActive(access.project);
    return {
      clientId: access.project.clientId,
      projectId,
      proposalId: null,
      sheetRules:
        purpose === 'sheet'
          ? { projectId, disciplines: PLAN_DISCIPLINES[access.project.plan] }
          : null,
    };
  }

  private async forProposal(
    actor: Actor,
    purpose: FilePurpose,
    projectId: string | undefined,
    proposalId: string | undefined,
  ): Promise<UploadScope> {
    const action = PROPOSAL_ACTION[purpose];
    if (
      action === undefined ||
      proposalId === undefined ||
      projectId !== undefined
    ) {
      throw this.invalid('proposalId');
    }
    const rows: { client_id: string }[] = await this.dataSource.query(
      `SELECT client_id FROM proposals WHERE id = $1`,
      [proposalId],
    );
    const clientId = rows[0]?.client_id;
    if (
      clientId === undefined ||
      (actor.side === 'client' && actor.clientId !== clientId)
    ) {
      throw new DomainError('not_found');
    }
    if (!can(actor, action, { clientId })) {
      throw new DomainError('forbidden');
    }
    return { clientId, projectId: null, proposalId, sheetRules: null };
  }

  private invalid(field: string): DomainError {
    return new DomainError('validation_failed', {
      details: { fields: [{ field, rules: ['required_for_this_purpose'] }] },
    });
  }
}
