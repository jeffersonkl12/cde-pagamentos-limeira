import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '@audit';
import {
  DomainError,
  KeysetPosition,
  Page,
  PageQuery,
  decodeCursor,
  toPage,
} from '@common';
import { TransactionService } from '@database';
import { Actor, can, emailDomain } from '@domain';
import { InvitationService, SessionService, UserEntity } from '@identity';
import { ProjectLogService } from '@projects';
import { CreatePersonDto } from '../dto/create-person.dto';
import { UpdatePersonDto } from '../dto/update-person.dto';
import { UserResponse } from '../dto/user-response.dto';
import { ClientEntity } from '../entities/client.entity';
import { translateDatabaseError } from './unique-conflicts';
import { mayCoordinate, refuseMeaninglessFlag } from './user-rules';

const USER_UNIQUES = [
  { constraint: 'users_email_key', field: 'email', rule: 'RN-CAD-08' },
];

/** People of a client company (spec RF-CAD-03, RN-CAD-03). */
@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(ClientEntity)
    private readonly clients: Repository<ClientEntity>,
    private readonly transactions: TransactionService,
    private readonly invitations: InvitationService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly projectLog: ProjectLogService,
  ) {}

  async list(clientId: string, query: PageQuery): Promise<Page<UserResponse>> {
    if ((await this.clients.countBy({ id: clientId })) === 0) {
      throw new DomainError('not_found');
    }
    const after = decodeCursor(query.cursor);
    const builder = this.users
      .createQueryBuilder('user')
      .where('user.clientId = :clientId', { clientId })
      .orderBy('user.name', 'ASC')
      .addOrderBy('user.id', 'ASC')
      .limit(query.limit + 1);
    if (after !== undefined) {
      builder.andWhere('(user.name, user.id) > (:sortKey, :id)', after);
    }
    const rows = await builder.getMany();
    const position = (row: UserEntity): KeysetPosition => ({
      sortKey: row.name,
      id: row.id,
    });
    const page = toPage(rows, query.limit, position);
    return { ...page, items: page.items.map((row) => UserResponse.from(row)) };
  }

  async create(
    actor: Actor,
    clientId: string,
    input: CreatePersonDto,
  ): Promise<UserResponse> {
    if (!can(actor, 'clientUser.register', { clientId })) {
      throw new DomainError('not_found');
    }
    const canAddPeople = input.canAddPeople ?? false;
    const mayCreateMasters = can(actor, 'clientUser.manage', { clientId });
    if (!mayCreateMasters && (input.role === 'master' || canAddPeople)) {
      // An authorized manager only adds; never a master, never the flag (spec RN-CAD-03).
      throw new DomainError('forbidden', { rule: 'RN-CAD-03' });
    }
    refuseMeaninglessFlag(input.role, canAddPeople, 'RN-CAD-03');

    return this.transactions.run(async (manager) => {
      const client = await manager
        .getRepository(ClientEntity)
        .findOneBy({ id: clientId });
      if (client === null) {
        throw new DomainError('not_found');
      }
      if (!client.active) {
        throw new DomainError('conflict', { rule: 'RN-CAD-03' });
      }
      return this.register(manager, client, input, canAddPeople);
    });
  }

  /**
   * Registers a person of the client and sends the invitation, inside the
   * caller's transaction. The caller has already decided the actor may do it.
   */
  async register(
    manager: EntityManager,
    client: ClientEntity,
    input: CreatePersonDto,
    canAddPeople: boolean,
  ): Promise<UserResponse> {
    if (emailDomain(input.email) !== client.emailDomain.toLowerCase()) {
      throw new DomainError('validation_failed', {
        rule: 'RN-CAD-03',
        details: { fields: [{ field: 'email', rules: ['client_domain'] }] },
      });
    }
    const user = manager.getRepository(UserEntity).create({
      side: 'client',
      clientId: client.id,
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      role: input.role,
      active: true,
      canAddPeople,
      professionalRegistration: null,
      notificationPreferences: {},
      passwordHash: null,
      invitationHash: null,
      invitationExpiresAt: null,
      lastLoginAt: null,
    });
    try {
      await manager.save(user);
    } catch (error) {
      translateDatabaseError(error, USER_UNIQUES);
    }
    await this.invitations.issue(manager, user);
    await this.audit.record(manager, {
      type: 'person.created',
      summary: 'Client person registered',
      entity: 'user',
      entityId: user.id,
      clientId: client.id,
    });
    const saved = await manager
      .getRepository(UserEntity)
      .findOneByOrFail({ id: user.id });
    return UserResponse.from(saved);
  }

  async update(
    actor: Actor,
    id: string,
    version: number,
    changes: UpdatePersonDto,
  ): Promise<UserResponse> {
    return this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id })
        .andWhere("user.side = 'client'")
        .getOne();
      // A person of another client looks exactly like one that does not exist.
      if (
        user === null ||
        !can(actor, 'clientUser.manage', { clientId: user.clientId })
      ) {
        throw new DomainError('not_found');
      }
      if (user.version !== version) {
        throw new DomainError('version_conflict', {
          details: { currentVersion: user.version },
        });
      }

      const role = changes.role ?? user.role;
      const active = changes.active ?? user.active;
      if (user.id === actor.id && (role !== 'master' || !active)) {
        throw new DomainError('conflict', { rule: 'RN-CAD-03' });
      }
      const canAddPeople =
        role === 'manager'
          ? (changes.canAddPeople ?? user.canAddPeople)
          : false;
      refuseMeaninglessFlag(role, changes.canAddPeople === true, 'RN-CAD-03');

      const reactivated = !user.active && active;
      user.name = changes.name ?? user.name;
      user.role = role;
      user.active = active;
      user.canAddPeople = canAddPeople;
      user.phone = changes.phone ?? user.phone;
      if (!active) {
        user.invitationHash = null;
        user.invitationExpiresAt = null;
      }
      await manager.save(user);
      if (!mayCoordinate(role, active)) {
        await this.dropCoordination(manager, actor, user.id);
      }

      if (!active) {
        await this.sessions.revokeAllOf(manager, user.id);
      }
      if (reactivated && user.passwordHash === null) {
        await this.invitations.issue(manager, user);
      }
      await this.audit.record(manager, {
        type: 'person.updated',
        summary: 'Client person updated',
        entity: 'user',
        entityId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
      const saved = await manager
        .getRepository(UserEntity)
        .findOneByOrFail({ id: user.id });
      return UserResponse.from(saved);
    });
  }
  /**
   * A person who can no longer coordinate stops being the coordinator of their
   * projects; the client master names another (spec RN-CAD-06, "coordenador a
   * indicar"). Leaving the stale row would block naming a new one: the database
   * refuses to touch an assignment of an inactive person.
   */
  private async dropCoordination(
    manager: EntityManager,
    actor: Actor,
    userId: string,
  ): Promise<void> {
    // The CTE makes the driver return plain rows: a bare DELETE ... RETURNING comes back as [rows, count].
    const dropped: { project_id: string }[] = await manager.query(
      `WITH gone AS (DELETE FROM project_assignments WHERE user_id = $1 AND role = 'coord' RETURNING project_id)
       SELECT project_id FROM gone`,
      [userId],
    );
    for (const project of dropped) {
      await this.projectLog.record(
        manager,
        project.project_id,
        actor,
        'permission',
        'Client coordinator removed: to be named again',
      );
    }
  }
}
