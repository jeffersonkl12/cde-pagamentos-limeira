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
import { AppConfig } from '@config';
import { TransactionService } from '@database';
import { Actor, emailDomain } from '@domain';
import { InvitationService, SessionService, UserEntity } from '@identity';
import { ProjectLogService } from '@projects';
import { CreateStaffDto } from '../dto/create-staff.dto';
import { UpdateStaffDto } from '../dto/update-staff.dto';
import { UserResponse } from '../dto/user-response.dto';
import { translateDatabaseError } from './unique-conflicts';
import { mayCoordinate, refuseMeaninglessFlag } from './user-rules';

const USER_UNIQUES = [
  { constraint: 'users_email_key', field: 'email', rule: 'RN-CAD-08' },
  { constraint: 'users_limeira_name_idx', field: 'name', rule: 'RN-CAD-04' },
];

/** Limeira's own people: master, manager, staff (spec RF-CAD-02, RN-CAD-04). */
@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly transactions: TransactionService,
    private readonly invitations: InvitationService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
    private readonly projectLog: ProjectLogService,
  ) {}

  async list(query: PageQuery): Promise<Page<UserResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.users
      .createQueryBuilder('user')
      .where("user.side = 'limeira'")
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

  /** Registers a person and sends the invitation in one transaction (spec 8.3). */
  async create(actor: Actor, input: CreateStaffDto): Promise<UserResponse> {
    const canAddPeople = input.canAddPeople ?? false;
    if (actor.role !== 'master' && (input.role === 'master' || canAddPeople)) {
      // An authorized manager only adds; never a master, never the flag (spec RN-CAD-04).
      throw new DomainError('forbidden', { rule: 'RN-CAD-04' });
    }
    refuseMeaninglessFlag(input.role, canAddPeople, 'RN-CAD-04');
    if (emailDomain(input.email) !== this.config.companyEmailDomain) {
      throw new DomainError('validation_failed', {
        rule: 'RN-CAD-04',
        details: { fields: [{ field: 'email', rules: ['company_domain'] }] },
      });
    }

    return this.transactions.run(async (manager) => {
      const user = manager.getRepository(UserEntity).create({
        side: 'limeira',
        clientId: null,
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        role: input.role,
        active: true,
        canAddPeople,
        professionalRegistration: input.professionalRegistration ?? null,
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
        type: 'staff.created',
        summary: 'Staff member registered',
        entity: 'user',
        entityId: user.id,
      });
      const saved = await manager
        .getRepository(UserEntity)
        .findOneByOrFail({ id: user.id });
      return UserResponse.from(saved);
    });
  }

  async update(
    actor: Actor,
    id: string,
    version: number,
    changes: UpdateStaffDto,
  ): Promise<UserResponse> {
    return this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id })
        .andWhere("user.side = 'limeira'")
        .getOne();
      if (user === null) {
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
        // Nobody removes their own master profile (spec RN-CAD-03, applied to the company's own side).
        throw new DomainError('conflict', { rule: 'RN-CAD-03' });
      }
      const canAddPeople =
        role === 'manager'
          ? (changes.canAddPeople ?? user.canAddPeople)
          : false;
      refuseMeaninglessFlag(role, changes.canAddPeople === true, 'RN-CAD-04');

      const reactivated = !user.active && active;
      user.role = role;
      user.active = active;
      user.canAddPeople = canAddPeople;
      user.phone = changes.phone ?? user.phone;
      if (changes.professionalRegistration !== undefined) {
        user.professionalRegistration =
          changes.professionalRegistration || null;
      }
      if (!active) {
        user.invitationHash = null;
        user.invitationExpiresAt = null;
      }
      await manager.save(user);
      if (!mayCoordinate(role, active)) {
        await this.handCoordinationOver(manager, actor, user.id);
      }

      if (!active) {
        // Deactivating ends every session of the person (spec RF-ACE-06, RN-CAD-07).
        await this.sessions.revokeAllOf(manager, user.id);
      }
      if (reactivated && user.passwordHash === null) {
        await this.invitations.issue(manager, user);
      }
      await this.audit.record(manager, {
        type: 'staff.updated',
        summary: 'Staff member updated',
        entity: 'user',
        entityId: user.id,
      });
      const saved = await manager
        .getRepository(UserEntity)
        .findOneByOrFail({ id: user.id });
      return UserResponse.from(saved);
    });
  }

  /**
   * A person who can no longer coordinate leaves their projects to the master
   * who made the change, in the same transaction (spec RN-CAD-05). A project
   * with an inactive coordinator would also refuse every later update.
   */
  private async handCoordinationOver(
    manager: EntityManager,
    actor: Actor,
    userId: string,
  ): Promise<void> {
    // The CTE makes the driver return plain rows: a bare UPDATE ... RETURNING comes back as [rows, count].
    const moved: { id: string }[] = await manager.query(
      `WITH moved AS (UPDATE projects SET coord_limeira_id = $2 WHERE coord_limeira_id = $1 RETURNING id)
       SELECT id FROM moved`,
      [userId, actor.id],
    );
    for (const project of moved) {
      await this.projectLog.record(
        manager,
        project.id,
        actor,
        'permission',
        'Limeira coordination passed to the master',
      );
    }
  }
}
