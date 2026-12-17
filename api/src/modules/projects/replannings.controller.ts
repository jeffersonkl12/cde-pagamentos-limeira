import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import {
  DecideReplanningDto,
  ProposeReplanningDto,
} from './dto/replanning-requests.dto';
import { ReplanningResponse } from './dto/replanning-response.dto';
import { ReplanningsService } from './services/replannings.service';

@Controller()
export class ReplanningsController {
  constructor(private readonly replannings: ReplanningsService) {}

  @Authorize('project.view')
  @Get('projects/:id/replannings')
  list(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ReplanningResponse[]> {
    return this.replannings.list(actor, id);
  }

  @Authorize('replanning.propose')
  @Post('projects/:id/replannings')
  propose(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ProposeReplanningDto,
  ): Promise<ReplanningResponse> {
    return this.replannings.propose(actor, id, body);
  }

  @Authorize('replanning.decide')
  @Post('replannings/:id/decide')
  @HttpCode(200)
  decide(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() body: DecideReplanningDto,
  ): Promise<ReplanningResponse> {
    return this.replannings.decide(actor, id, body);
  }

  @Authorize('replanning.acknowledge')
  @Post('replannings/:id/acknowledge')
  @HttpCode(200)
  acknowledge(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<ReplanningResponse> {
    return this.replannings.acknowledge(actor, id);
  }
}
