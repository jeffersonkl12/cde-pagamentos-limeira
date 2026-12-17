import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

/**
 * Runs one use case as one ACID transaction (spec RNF-05): state change, log,
 * event and outbox row commit together or not at all. Use cases lock the
 * aggregate they change with `manager.createQueryBuilder().setLock('pessimistic_write')`
 * before checking pre-conditions (spec RNF-06).
 */
@Injectable()
export class TransactionService {
  constructor(private readonly dataSource: DataSource) {}

  run<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(work);
  }
}
