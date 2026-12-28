import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Authorize, CurrentActor, Page, PageQuery } from '@common';
import type { Actor } from '@domain';
import {
  AssignmentDto,
  CancelProjectDto,
  CoordinationDto,
  ResponsibleDto,
} from './dto/project-requests.dto';
import { LogEntryResponse, ProjectResponse } from './dto/project-response.dto';
import {
  ProjectTimelineService,
  ScheduleResponse,
} from './services/project-timeline.service';
import { ProjectsService } from './services/projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly timeline: ProjectTimelineService,
  ) {}

  @Authorize('project.view')
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ): Promise<Page<ProjectResponse>> {
    return this.projects.list(actor, query);
  }

  @Authorize('project.view')
  @Get(':id')
  get(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ProjectResponse> {
    return this.projects.get(actor, id);
  }

  @Authorize('project.view')
  @Get(':id/schedule')
  schedule(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ScheduleResponse> {
    return this.timeline.get(actor, id);
  }

  @Authorize('project.view')
  @Get(':id/log')
  log(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Query() query: PageQuery,
  ): Promise<Page<LogEntryResponse>> {
    return this.projects.log(actor, id, query);
  }

  @Authorize('coordination.limeira.change')
  @Put(':id/coordination/limeira')
  changeLimeiraCoordinator(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CoordinationDto,
  ): Promise<ProjectResponse> {
    return this.projects.changeLimeiraCoordinator(actor, id, body.userId);
  }

  @Authorize('coordination.limeira.change')
  @Put(':id/responsibles/:discipline')
  changeResponsible(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('discipline') discipline: string,
    @Body() body: ResponsibleDto,
  ): Promise<ProjectResponse> {
    return this.projects.changeResponsible(
      actor,
      id,
      discipline,
      body.authorId,
    );
  }

  @Authorize('coordination.client.change')
  @Put(':id/assignments/:userId')
  assign(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() body: AssignmentDto,
  ): Promise<ProjectResponse> {
    return this.projects.assign(actor, id, userId, body.role);
  }

  @Authorize('coordination.client.change')
  @Delete(':id/assignments/:userId')
  unassign(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('userId') userId: string,
  ): Promise<ProjectResponse> {
    return this.projects.unassign(actor, id, userId);
  }

  @Authorize('project.cancel')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CancelProjectDto,
  ): Promise<ProjectResponse> {
    return this.projects.cancel(actor, id, body.reason);
  }
}
