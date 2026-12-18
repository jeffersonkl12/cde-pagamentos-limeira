import { Module } from '@nestjs/common';
import { AuditModule } from '@audit';
import { CommonModule } from '@common';
import { AppConfigModule } from '@config';
import { DatabaseModule } from '@database';
import { HealthModule } from '@health';
import { IdentityModule } from '@identity';
import { MetricsModule } from '@metrics';
import { InfraModule } from '@infra';
import { ContractingModule } from '@contracting';
import { ProjectsModule } from '@projects';
import { DocumentsModule } from '@documents';
import { FinanceModule } from '@finance';
import { FilesModule } from '@files';
import { ModelsModule } from '@models';
import { NotesModule } from '@notes';
import { NotificationsModule } from '@notifications';
import { ProposalsModule } from '@proposals';
import { StagesModule } from '@stages';
import { RegistersModule } from '@registers';

@Module({
  imports: [
    AppConfigModule.forRoot(),
    CommonModule,
    DatabaseModule,
    InfraModule,
    AuditModule,
    HealthModule,
    MetricsModule,
    IdentityModule,
    RegistersModule,
    ProposalsModule,
    ContractingModule,
    ProjectsModule,
    StagesModule,
    NotesModule,
    FilesModule,
    ModelsModule,
    DocumentsModule,
    FinanceModule,
    NotificationsModule,
  ],
})
export class AppModule {}
