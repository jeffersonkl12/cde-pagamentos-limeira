import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FilesModule } from '@files';
import { ProposalRequestEntity } from './entities/proposal-request.entity';
import { ProposalEntity } from './entities/proposal.entity';
import { ProposalRequestsController } from './proposal-requests.controller';
import { RulesController } from './rules.controller';
import { ProposalsController } from './proposals.controller';
import { ProposalRequestsService } from './services/proposal-requests.service';
import { ProposalsService } from './services/proposals.service';

@Module({
  imports: [
    FilesModule,
    TypeOrmModule.forFeature([ProposalRequestEntity, ProposalEntity]),
  ],
  controllers: [
    ProposalRequestsController,
    ProposalsController,
    RulesController,
  ],
  providers: [ProposalRequestsService, ProposalsService],
  exports: [ProposalsService, TypeOrmModule],
})
export class ProposalsModule {}
