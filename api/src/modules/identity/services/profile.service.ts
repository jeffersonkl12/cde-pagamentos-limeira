import { Injectable } from '@nestjs/common';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { MeResponse } from '../dto/me-response.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { UserEntity } from '../entities/user.entity';
import { AuthService } from './auth.service';

const PREFERENCE_KEYS = ['email', 'whats', 'pend', 'rev', 'resp'] as const;

@Injectable()
export class ProfileService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  /** A person edits only their own phone and notification preferences (spec RN-CAD-09). */
  async update(userId: string, changes: UpdateProfileDto): Promise<MeResponse> {
    await this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId })
        .getOne();
      if (user === null) {
        throw new DomainError('unauthenticated');
      }
      if (changes.phone !== undefined) {
        user.phone = changes.phone;
      }
      if (changes.notificationPreferences !== undefined) {
        // Only the keys the caller sent: a DTO instance has every key, set or not.
        const merged = { ...user.notificationPreferences };
        for (const key of PREFERENCE_KEYS) {
          const value = changes.notificationPreferences[key];
          if (value !== undefined) {
            merged[key] = value;
          }
        }
        user.notificationPreferences = merged;
      }
      await manager.save(user);
      await this.audit.record(manager, {
        type: 'profile.updated',
        summary: 'Profile updated',
        entity: 'user',
        entityId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
    });
    return this.auth.me(userId);
  }
}
