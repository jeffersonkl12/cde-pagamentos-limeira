import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { AppConfig } from '@config';
import { TransactionService } from '@database';
import { emailDomain, normalizeEmail } from '@domain';
import { UserEntity } from '../entities/user.entity';
import { InvitationService } from './invitation.service';

export interface CreatedMaster {
  readonly userId: string;
  /** Single-use token of the invitation. Hand it to the person; never log it. */
  readonly invitationToken: string;
}

/**
 * Creates the first Limeira master. There is no public sign-up (spec RN-CAD-01),
 * so somebody with access to the servers has to start the chain; this is what
 * the operator CLI calls.
 */
@Injectable()
export class BootstrapService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly transactions: TransactionService,
    private readonly invitations: InvitationService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  async createMaster(name: string, email: string): Promise<CreatedMaster> {
    const address = normalizeEmail(email);
    if (emailDomain(address) !== this.config.companyEmailDomain) {
      throw new DomainError('validation_failed', {
        rule: 'RN-CAD-04',
        details: { fields: [{ field: 'email', rules: ['company_domain'] }] },
      });
    }
    return this.transactions.run(async (manager) => {
      if (
        (await manager.getRepository(UserEntity).countBy({ email: address })) >
        0
      ) {
        throw new DomainError('conflict', { rule: 'RN-CAD-08' });
      }
      const user = manager.getRepository(UserEntity).create({
        side: 'limeira',
        clientId: null,
        name: name.trim(),
        email: address,
        phone: null,
        role: 'master',
        active: true,
        canAddPeople: false,
        professionalRegistration: null,
        notificationPreferences: {},
        passwordHash: null,
        invitationHash: null,
        invitationExpiresAt: null,
        lastLoginAt: null,
      });
      await manager.save(user);
      const invitationToken = await this.invitations.issue(manager, user);
      await this.audit.record(manager, {
        type: 'admin',
        summary: 'Limeira master created from the command line',
        entity: 'user',
        entityId: user.id,
      });
      return { userId: user.id, invitationToken };
    });
  }
}
