import { Global, Module } from '@nestjs/common';
import { Clock } from '@domain';
import { OutboxService } from './outbox.service';
import { SystemClock } from './system-clock';

/** Adapters to the outside world. Later: file storage, e-mail, n8n (spec 11.3). */
@Global()
@Module({
  providers: [{ provide: Clock, useClass: SystemClock }, OutboxService],
  exports: [Clock, OutboxService],
})
export class InfraModule {}
