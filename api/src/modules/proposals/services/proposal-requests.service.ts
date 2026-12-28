import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError, Page, PageQuery, decodeCursor, toPage } from '@common';
import { TransactionService, nextBusinessId } from '@database';
import {
  Actor,
  Clock,
  RULES,
  addBusinessDays,
  reaches,
  toBusinessDate,
} from '@domain';
import { FilesService } from '@files';
import { OutboxService } from '@infra';
import { CreateProposalRequestDto } from '../dto/create-proposal-request.dto';
import {
  ProposalRequestResponse,
  RequestAttachmentResponse,
} from '../dto/proposal-request-response.dto';
import { ProposalRequestEntity } from '../entities/proposal-request.entity';
import { commercialRecipients } from './client-recipients';

export const REQUEST_OUT_OF_SCOPE_EMAIL = 'proposal_request.out_of_scope.email';

@Injectable()
export class ProposalRequestsService {
  constructor(
    @InjectRepository(ProposalRequestEntity)
    private readonly requests: Repository<ProposalRequestEntity>,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly files: FilesService,
    private readonly clock: Clock,
  ) {}

  /** A client master or finance person asks for a proposal (spec RF-PED-01, RN-PRO-01). */
  async create(
    actor: Actor,
    input: CreateProposalRequestDto,
  ): Promise<ProposalRequestResponse> {
    const clientId = actor.clientId;
    if (clientId === null) {
      throw new DomainError('forbidden');
    }
    return this.transactions.run(async (manager) => {
      const year = Number(this.clock.today().slice(0, 4));
      const request = manager.getRepository(ProposalRequestEntity).create({
        id: await nextBusinessId(manager, 'proposal_request', 'PED', year),
        clientId,
        createdBy: actor.id,
        disciplines: input.disciplines,
        answers: input.answers,
        proposalId: null,
        outOfScope: null,
      });
      await manager.save(request);
      await this.files.attachAll(manager, actor, input.fileIds ?? [], {
        purpose: 'request_attachment',
        linkType: 'proposal_request',
        linkId: request.id,
      });
      await this.audit.record(manager, {
        type: 'proposal_request.created',
        summary: 'Proposal requested',
        entity: 'proposal_request',
        entityId: request.id,
        clientId,
      });
      const saved = await manager
        .getRepository(ProposalRequestEntity)
        .findOneByOrFail({ id: request.id });
      return this.presentOne(manager, saved);
    });
  }

  async list(
    actor: Actor,
    query: PageQuery,
  ): Promise<Page<ProposalRequestResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.requests
      .createQueryBuilder('request')
      .orderBy('request.createdAt', 'DESC')
      .addOrderBy('request.id', 'DESC')
      .limit(query.limit + 1);
    if (actor.side === 'client') {
      builder.where('request.clientId = :clientId', {
        clientId: actor.clientId,
      });
    }
    if (after !== undefined) {
      builder.andWhere(
        '(request.createdAt, request.id) < (:sortKey, :id)',
        after,
      );
    }
    const page = toPage(await builder.getMany(), query.limit, (row) => ({
      sortKey: row.createdAt.toISOString(),
      id: row.id,
    }));
    const files = await this.attachmentsOf(
      this.requests.manager,
      page.items.map((row) => row.id),
    );
    return {
      ...page,
      items: page.items.map((row) => this.present(row, files.get(row.id))),
    };
  }

  async get(actor: Actor, id: string): Promise<ProposalRequestResponse> {
    const request = await this.requests.findOneBy({ id });
    if (request === null || !reaches(actor, request.clientId)) {
      throw new DomainError('not_found');
    }
    return this.presentOne(this.requests.manager, request);
  }

  /** Limeira answers "out of scope" instead of with a proposal; the client is e-mailed (spec RN-PRO-02). */
  async markOutOfScope(
    actor: Actor,
    id: string,
    message: string,
  ): Promise<ProposalRequestResponse> {
    return this.transactions.run(async (manager) => {
      const request = await manager
        .getRepository(ProposalRequestEntity)
        .createQueryBuilder('request')
        .setLock('pessimistic_write')
        .where('request.id = :id', { id })
        .getOne();
      if (request === null) {
        throw new DomainError('not_found');
      }
      if (request.proposalId !== null || request.outOfScope !== null) {
        throw new DomainError('conflict', { rule: 'RN-PRO-02' });
      }
      request.outOfScope = {
        at: this.clock.now().toISOString(),
        by: actor.id,
        message,
      };
      await manager.save(request);

      const recipients = await commercialRecipients(manager, request.clientId);
      await this.outbox.enqueue(manager, REQUEST_OUT_OF_SCOPE_EMAIL, {
        requestId: request.id,
        clientId: request.clientId,
        to: recipients,
        message,
      });
      await this.audit.record(manager, {
        type: 'proposal_request.out_of_scope',
        summary: 'Request answered as out of scope',
        entity: 'proposal_request',
        entityId: request.id,
        clientId: request.clientId,
      });
      return this.presentOne(manager, request);
    });
  }

  /** The files of each request, in the order they were sent. */
  private async attachmentsOf(
    manager: EntityManager,
    requestIds: readonly string[],
  ): Promise<Map<string, RequestAttachmentResponse[]>> {
    const rows: {
      id: string;
      name: string;
      size: string;
      link_id: string;
    }[] = await manager.query(
      `SELECT id, name, size, link_id FROM files
        WHERE status = 'linked' AND link_type = 'proposal_request' AND link_id = ANY($1)
        ORDER BY uploaded_at, id`,
      [requestIds],
    );
    const byRequest = new Map<string, RequestAttachmentResponse[]>();
    for (const row of rows) {
      const files = byRequest.get(row.link_id) ?? [];
      files.push({ id: row.id, name: row.name, size: Number(row.size) });
      byRequest.set(row.link_id, files);
    }
    return byRequest;
  }

  private async presentOne(
    manager: EntityManager,
    request: ProposalRequestEntity,
  ): Promise<ProposalRequestResponse> {
    const files = await this.attachmentsOf(manager, [request.id]);
    return this.present(request, files.get(request.id));
  }

  private present(
    request: ProposalRequestEntity,
    files: RequestAttachmentResponse[] = [],
  ): ProposalRequestResponse {
    const sentOn = toBusinessDate(request.createdAt);
    return ProposalRequestResponse.from(
      request,
      addBusinessDays(sentOn, RULES.requestResponseBusinessDays),
      files,
    );
  }
}
