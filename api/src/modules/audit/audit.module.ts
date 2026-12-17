import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditService } from './audit.service';
import { EventEntity } from './entities/event.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([EventEntity])],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
