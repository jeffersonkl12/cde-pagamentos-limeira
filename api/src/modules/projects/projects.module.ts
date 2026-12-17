import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectEntity } from './entities/project.entity';
import { WaitingService } from './services/waiting.service';
import { ReplanningsController } from './replannings.controller';
import { ReplanningsService } from './services/replannings.service';
import { ProjectsController } from './projects.controller';
import { DeliveryService } from './services/delivery.service';
import { PaymentStateService } from './services/payment-state.service';
import { ProjectAccessService } from './services/project-access.service';
import { ProjectNotifierService } from './services/project-notifier.service';
import { ProjectLogService } from './services/project-log.service';
import { ProjectTimelineService } from './services/project-timeline.service';
import { ProjectViewService } from './services/project-view.service';
import { ProjectsService } from './services/projects.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProjectEntity])],
  controllers: [ProjectsController, ReplanningsController],
  providers: [
    ProjectsService,
    ProjectAccessService,
    ProjectLogService,
    ProjectViewService,
    ProjectTimelineService,
    PaymentStateService,
    ProjectNotifierService,
    ReplanningsService,
    WaitingService,
    DeliveryService,
  ],
  exports: [
    ProjectsService,
    ProjectAccessService,
    ProjectLogService,
    ProjectNotifierService,
    PaymentStateService,
    WaitingService,
    DeliveryService,
    TypeOrmModule,
  ],
})
export class ProjectsModule {}
