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
import { TransactionService } from '@database';
import { CreateDesignerDto } from '../dto/create-designer.dto';
import { DesignerResponse } from '../dto/designer-response.dto';
import { UpdateDesignerDto } from '../dto/update-designer.dto';
import { DesignerEntity } from '../entities/designer.entity';
import { translateDatabaseError } from './unique-conflicts';

const UNIQUES = [
  { constraint: 'designers_name_idx', field: 'name', rule: 'RN-CAD-04' },
];

/** Architects and engineers who sign documents; a register only, with no account (spec RF-CAD-02). */
@Injectable()
export class DesignersService {
  constructor(
    @InjectRepository(DesignerEntity)
    private readonly designers: Repository<DesignerEntity>,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async list(query: PageQuery): Promise<Page<DesignerResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.designers
      .createQueryBuilder('designer')
      .orderBy('designer.name', 'ASC')
      .addOrderBy('designer.id', 'ASC')
      .limit(query.limit + 1);
    if (after !== undefined) {
      builder.where('(designer.name, designer.id) > (:sortKey, :id)', after);
    }
    const rows = await builder.getMany();
    const position = (row: DesignerEntity): KeysetPosition => ({
      sortKey: row.name,
      id: row.id,
    });
    const page = toPage(rows, query.limit, position);
    return {
      ...page,
      items: page.items.map((row) => DesignerResponse.from(row)),
    };
  }

  create(input: CreateDesignerDto): Promise<DesignerResponse> {
    return this.transactions.run(async (manager) => {
      const designer = manager.getRepository(DesignerEntity).create({
        name: input.name,
        training: input.training,
        registration: input.registration,
        email: input.email ?? null,
        active: true,
      });
      try {
        await manager.save(designer);
      } catch (error) {
        translateDatabaseError(error, UNIQUES);
      }
      await this.audit.record(manager, {
        type: 'designer.created',
        summary: 'Designer registered',
        entity: 'designer',
        entityId: designer.id,
      });
      return DesignerResponse.from(designer);
    });
  }

  update(
    id: string,
    version: number,
    changes: UpdateDesignerDto,
  ): Promise<DesignerResponse> {
    return this.transactions.run(async (manager) => {
      const designer = await manager
        .getRepository(DesignerEntity)
        .createQueryBuilder('designer')
        .setLock('pessimistic_write')
        .where('designer.id = :id', { id })
        .getOne();
      if (designer === null) {
        throw new DomainError('not_found');
      }
      if (designer.version !== version) {
        throw new DomainError('version_conflict', {
          details: { currentVersion: designer.version },
        });
      }
      designer.name = changes.name ?? designer.name;
      designer.training = changes.training ?? designer.training;
      designer.registration = changes.registration ?? designer.registration;
      designer.email = changes.email ?? designer.email;
      designer.active = changes.active ?? designer.active;
      try {
        await manager.save(designer);
      } catch (error) {
        translateDatabaseError(error, UNIQUES);
      }
      await this.audit.record(manager, {
        type: 'designer.updated',
        summary: 'Designer updated',
        entity: 'designer',
        entityId: designer.id,
      });
      return DesignerResponse.from(designer);
    });
  }
}
