import { Module } from '@nestjs/common';
import { ContractingModule } from '@contracting';
import { ProjectsModule } from '@projects';
import { ProposalsModule } from '@proposals';
import { ApprovalsService } from './services/approvals.service';
import { PhasesService } from './services/phases.service';
import { RevisionsService } from './services/revisions.service';
import { SheetSetsService } from './services/sheet-sets.service';
import { StageProgressService } from './services/stage-progress.service';
import { StagesQueryService } from './services/stages-query.service';
import { StagesController } from './stages.controller';

@Module({
  imports: [ProjectsModule, ContractingModule, ProposalsModule],
  controllers: [StagesController],
  providers: [
    PhasesService,
    StageProgressService,
    StagesQueryService,
    RevisionsService,
    ApprovalsService,
    SheetSetsService,
  ],
  exports: [PhasesService],
})
export class StagesModule {}
