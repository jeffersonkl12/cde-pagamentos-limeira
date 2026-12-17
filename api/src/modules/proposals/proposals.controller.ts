import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Authorize, CurrentActor, Page, PageQuery } from '@common';
import type { Actor } from '@domain';
import { CreateProposalDto } from './dto/create-proposal.dto';
import {
  AttachProposalPageDto,
  DoNotPesterDto,
  RenewProposalDto,
  RequestAdjustmentsDto,
} from './dto/proposal-actions.dto';
import { ProposalResponse } from './dto/proposal-response.dto';
import { ReviseProposalDto } from './dto/revise-proposal.dto';
import { ProposalsService } from './services/proposals.service';

@Controller('proposals')
export class ProposalsController {
  constructor(private readonly proposals: ProposalsService) {}

  @Authorize('proposal.manage')
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body() body: CreateProposalDto,
  ): Promise<ProposalResponse> {
    return this.proposals.create(actor, body);
  }

  @Authorize('proposal.view')
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ): Promise<Page<ProposalResponse>> {
    return this.proposals.list(actor, query);
  }

  @Authorize('proposal.view')
  @Get(':id')
  get(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ProposalResponse> {
    return this.proposals.get(actor, id);
  }

  @Authorize('proposal.approve')
  @Post(':id/request-adjustments')
  @HttpCode(200)
  requestAdjustments(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: RequestAdjustmentsDto,
  ): Promise<ProposalResponse> {
    return this.proposals.requestAdjustments(actor, id, body.reason);
  }

  @Authorize('proposal.manage')
  @Post(':id/page')
  @HttpCode(200)
  attachPage(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: AttachProposalPageDto,
  ): Promise<ProposalResponse> {
    return this.proposals.attachPage(actor, id, body.fileId);
  }

  @Authorize('proposal.manage')
  @Post(':id/revisions')
  revise(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ReviseProposalDto,
  ): Promise<ProposalResponse> {
    return this.proposals.revise(actor, id, body);
  }

  @Authorize('proposal.manage')
  @Post(':id/renew')
  @HttpCode(200)
  renew(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: RenewProposalDto,
  ): Promise<ProposalResponse> {
    return this.proposals.renew(actor, id, body);
  }

  @Authorize('proposal.manage')
  @Put(':id/do-not-pester')
  setDoNotPester(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: DoNotPesterDto,
  ): Promise<ProposalResponse> {
    return this.proposals.setDoNotPester(actor, id, body.active);
  }
}
