import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import {
  ApprovePhaseDto,
  CreateRevisionDto,
  CreateSheetSetDto,
  PublishA2Dto,
  RequestAdjustmentsDto,
  SetThumbnailDto,
} from './dto/stage-requests.dto';
import { PendingsResponse } from './dto/pendings-response.dto';
import {
  PhaseDetailResponse,
  RevisionThumbnailResponse,
} from './dto/stage-response.dto';
import { ApprovalsService } from './services/approvals.service';
import { PendingsService } from './services/pendings.service';
import { RevisionsService } from './services/revisions.service';
import { SheetSetsService } from './services/sheet-sets.service';
import { StagesQueryService } from './services/stages-query.service';

@Controller('projects/:id')
export class StagesController {
  constructor(
    private readonly query: StagesQueryService,
    private readonly revisions: RevisionsService,
    private readonly approvals: ApprovalsService,
    private readonly sets: SheetSetsService,
    private readonly pendings: PendingsService,
  ) {}

  /** Whose turn it is (spec RN-PRJ-08): what waits for the client and what waits for Limeira. */
  @Authorize('project.view')
  @Get('pendings')
  pending(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<PendingsResponse> {
    return this.pendings.forProject(actor, id);
  }

  @Authorize('project.view')
  @Get('phases')
  phases(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<PhaseDetailResponse[]> {
    return this.query.all(actor, id);
  }

  @Authorize('delivery.publish')
  @Post('models/:phase/revisions')
  createRevision(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('phase') phase: string,
    @Body() body: CreateRevisionDto,
  ): Promise<PhaseDetailResponse> {
    return this.revisions.createRevision(actor, id, phase, body);
  }

  /** The reader's picture of the revision, drawn in the browser and uploaded as a `thumbnail` file. */
  @Authorize('delivery.publish')
  @Post('models/:phase/revisions/:code/thumbnail')
  @HttpCode(200)
  setThumbnail(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('phase') phase: string,
    @Param('code') code: string,
    @Body() body: SetThumbnailDto,
  ): Promise<RevisionThumbnailResponse> {
    return this.revisions.setThumbnail(actor, id, phase, code, body.fileId);
  }

  @Authorize('delivery.publish')
  @Post('models/:phase/publish-c')
  @HttpCode(200)
  publishC(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('phase') phase: string,
  ): Promise<PhaseDetailResponse> {
    return this.revisions.publishC(actor, id, phase);
  }

  @Authorize('delivery.publish')
  @Post('phases/preliminary/publish')
  @HttpCode(200)
  publishPreliminary(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<PhaseDetailResponse> {
    return this.revisions.publishPreliminary(actor, id);
  }

  @Authorize('stage.approve')
  @Post('phases/:phase/approve')
  @HttpCode(200)
  approve(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('phase') phase: string,
    @Body() body: ApprovePhaseDto,
  ): Promise<PhaseDetailResponse> {
    return this.approvals.approve(actor, id, phase, body);
  }

  @Authorize('stage.approve')
  @Post('phases/:phase/request-adjustments')
  @HttpCode(200)
  requestAdjustments(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('phase') phase: string,
    @Body() body: RequestAdjustmentsDto,
  ): Promise<PhaseDetailResponse> {
    return this.approvals.requestAdjustments(actor, id, phase, body);
  }

  @Authorize('delivery.publish')
  @Post('executive/sets')
  createSet(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CreateSheetSetDto,
  ): Promise<PhaseDetailResponse> {
    return this.sets.createSet(actor, id, body);
  }

  @Authorize('delivery.publish')
  @Post('executive/sets/:discipline/publish-a2')
  @HttpCode(200)
  publishA2(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('discipline') discipline: string,
    @Body() declaration: PublishA2Dto,
  ): Promise<PhaseDetailResponse> {
    return this.sets.publishA2(
      actor,
      id,
      discipline,
      declaration.onlyStampChanged,
    );
  }
}
