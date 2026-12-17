import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Authorize, CurrentActor, Page, PageQuery } from '@common';
import type { Actor } from '@domain';
import { CreateProposalRequestDto } from './dto/create-proposal-request.dto';
import { OutOfScopeDto } from './dto/out-of-scope.dto';
import { ProposalRequestResponse } from './dto/proposal-request-response.dto';
import { ProposalRequestsService } from './services/proposal-requests.service';

@Controller('proposal-requests')
export class ProposalRequestsController {
  constructor(private readonly requests: ProposalRequestsService) {}

  @Authorize('proposalRequest.submit')
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body() body: CreateProposalRequestDto,
  ): Promise<ProposalRequestResponse> {
    return this.requests.create(actor, body);
  }

  @Authorize('proposalRequest.view')
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ): Promise<Page<ProposalRequestResponse>> {
    return this.requests.list(actor, query);
  }

  @Authorize('proposalRequest.view')
  @Get(':id')
  get(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ProposalRequestResponse> {
    return this.requests.get(actor, id);
  }

  @Authorize('proposalRequest.respond')
  @Post(':id/out-of-scope')
  @HttpCode(200)
  outOfScope(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: OutOfScopeDto,
  ): Promise<ProposalRequestResponse> {
    return this.requests.markOutOfScope(actor, id, body.message);
  }
}
