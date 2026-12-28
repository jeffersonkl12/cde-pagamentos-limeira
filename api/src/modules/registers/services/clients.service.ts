import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '@audit';
import {
  DomainError,
  KeysetPosition,
  Page,
  PageQuery,
  decodeCursor,
  toPage,
} from '@common';
import { TransactionService, nextBusinessId } from '@database';
import { Clock } from '@domain';
import { ClientResponse } from '../dto/client-response.dto';
import { CreateClientDto } from '../dto/create-client.dto';
import { UpdateClientDto } from '../dto/update-client.dto';
import { ClientEntity } from '../entities/client.entity';
import { PeopleService } from './people.service';
import { translateDatabaseError } from './unique-conflicts';

const ID_DIGITS = 6;

@Injectable()
export class ClientsService {
  constructor(
    @InjectRepository(ClientEntity)
    private readonly clients: Repository<ClientEntity>,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    private readonly people: PeopleService,
  ) {}

  async list(query: PageQuery): Promise<Page<ClientResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.clients
      .createQueryBuilder('client')
      .orderBy('client.tradeName', 'ASC')
      .addOrderBy('client.id', 'ASC')
      .limit(query.limit + 1);
    if (after !== undefined) {
      builder.where('(client.tradeName, client.id) > (:sortKey, :id)', after);
    }
    const rows = await builder.getMany();
    const position = (row: ClientEntity): KeysetPosition => ({
      sortKey: row.tradeName,
      id: row.id,
    });
    const page = toPage(rows, query.limit, position);
    return {
      ...page,
      items: page.items.map((row) => ClientResponse.from(row)),
    };
  }

  async get(id: string): Promise<ClientResponse> {
    const client = await this.clients.findOne({ where: { id } });
    if (client === null) {
      throw new DomainError('not_found');
    }
    return ClientResponse.from(client);
  }

  async create(input: CreateClientDto): Promise<ClientResponse> {
    return this.transactions.run(async (manager) => {
      await this.refuseFreeDomain(manager, input.emailDomain);
      const id = await nextBusinessId(manager, 'client', 'CLI', 0, ID_DIGITS);
      const client = manager.getRepository(ClientEntity).create({
        id,
        cnpj: input.cnpj,
        legalName: input.legalName,
        tradeName: input.tradeName,
        city: input.city ?? null,
        emailDomain: input.emailDomain,
        since: this.clock.today(),
        active: true,
      });
      try {
        await manager.save(client);
      } catch (error) {
        translateDatabaseError(error, [
          { constraint: 'cnpj', field: 'cnpj', rule: 'RN-CAD-02' },
          {
            constraint: 'email_domain',
            field: 'emailDomain',
            rule: 'RN-CAD-02',
          },
        ]);
      }
      await this.audit.record(manager, {
        type: 'client.created',
        summary: 'Client registered',
        entity: 'client',
        entityId: id,
        clientId: id,
      });
      if (input.master !== undefined) {
        // The company is never left without the master it was registered with.
        const { name, email, phone } = input.master;
        await this.people.register(
          manager,
          client,
          { name, email, phone, role: 'master' },
          false,
        );
      }
      return ClientResponse.from(client);
    });
  }

  async update(
    id: string,
    version: number,
    changes: UpdateClientDto,
  ): Promise<ClientResponse> {
    return this.transactions.run(async (manager) => {
      const client = await manager
        .getRepository(ClientEntity)
        .createQueryBuilder('client')
        .setLock('pessimistic_write')
        .where('client.id = :id', { id })
        .getOne();
      if (client === null) {
        throw new DomainError('not_found');
      }
      if (client.version !== version) {
        throw new DomainError('version_conflict', {
          details: { currentVersion: client.version },
        });
      }
      if (
        changes.emailDomain !== undefined &&
        changes.emailDomain !== client.emailDomain
      ) {
        // People who already have access keep their e-mail; only new ones must use the new domain (S-06).
        await this.refuseFreeDomain(manager, changes.emailDomain);
        client.emailDomain = changes.emailDomain;
      }
      client.legalName = changes.legalName ?? client.legalName;
      client.tradeName = changes.tradeName ?? client.tradeName;
      client.city = changes.city ?? client.city;
      client.active = changes.active ?? client.active;
      try {
        await manager.save(client);
      } catch (error) {
        translateDatabaseError(error, [
          {
            constraint: 'email_domain',
            field: 'emailDomain',
            rule: 'RN-CAD-02',
          },
        ]);
      }
      await this.audit.record(manager, {
        type: 'client.updated',
        summary: 'Client updated',
        entity: 'client',
        entityId: id,
        clientId: id,
      });
      return ClientResponse.from(client);
    });
  }

  private async refuseFreeDomain(
    manager: { query(sql: string, parameters: unknown[]): Promise<unknown> },
    domain: string,
  ): Promise<void> {
    const free = await manager.query(
      `SELECT 1 FROM free_email_domains WHERE domain = $1`,
      [domain],
    );
    if (Array.isArray(free) && free.length > 0) {
      throw new DomainError('validation_failed', {
        rule: 'RN-CAD-02',
        details: { fields: [{ field: 'emailDomain', rules: ['free_domain'] }] },
      });
    }
  }
}
