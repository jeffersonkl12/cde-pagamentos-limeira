import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { AppConfig } from '@config';
import { TransactionService } from '@database';
import { Actor, Clock, can } from '@domain';
import { OutboxService } from '@infra';
import { UserEntity } from '../entities/user.entity';
import { generateToken, hashToken } from './token';

export const INVITATION_EMAIL = 'invitation.email';

/**
 * Single-use invitation links (spec RF-ACE-02): the same mechanism creates a
 * password for a new person and resets a forgotten one.
 */
@Injectable()
export class InvitationService {
  constructor(
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly outbox: OutboxService,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Replaces any pending invitation of the person and queues the e-mail in the
   * same transaction. Returns the token only for the operator CLI, which has no
   * mailer; every other caller must ignore it (spec SEG-17).
   */
  async issue(manager: EntityManager, user: UserEntity): Promise<string> {
    const token = generateToken();
    const expiresAt = new Date(
      this.clock.now().getTime() + this.config.invitationTtlMs,
    );
    await manager.update(UserEntity, user.id, {
      invitationHash: hashToken(token),
      invitationExpiresAt: expiresAt,
    });
    await this.outbox.enqueue(manager, INVITATION_EMAIL, {
      userId: user.id,
      to: user.email,
      name: user.name,
      token,
      expiresAt: expiresAt.toISOString(),
    });
    return token;
  }

  /** Sends a fresh invitation to a person of the same side (and client) as the caller (spec RF-ACE-04). */
  async resend(actor: Actor, userId: string): Promise<void> {
    await this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId })
        .getOne();
      // Someone outside the caller's reach looks exactly like someone who does not exist.
      if (
        user === null ||
        !can(actor, 'user.invite', { clientId: user.clientId, side: user.side })
      ) {
        throw new DomainError('not_found');
      }
      if (!user.active) {
        throw new DomainError('conflict', { rule: 'RN-CAD-07' });
      }
      await this.issue(manager, user);
      await this.audit.record(manager, {
        type: 'invitation.sent',
        summary: 'Invitation sent',
        entity: 'user',
        entityId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
    });
  }
}
