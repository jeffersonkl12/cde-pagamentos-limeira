export { ProposalsModule } from './proposals.module';
export { ProposalEntity } from './entities/proposal.entity';
export type {
  ContractingCancelled,
  PricePerM2,
} from './entities/proposal.entity';
export { ProposalRequestEntity } from './entities/proposal-request.entity';
export { ProposalsService } from './services/proposals.service';
export type { Approval } from './services/proposals.service';
export { ApproveProposalDto } from './dto/proposal-actions.dto';
export { ProposalResponse } from './dto/proposal-response.dto';
export { commercialRecipients } from './services/client-recipients';
