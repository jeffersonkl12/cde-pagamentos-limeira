import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { ConfirmDownloadDto } from './dto/document-requests.dto';
import { DownloadConfirmationResponse } from './dto/document-response.dto';
import { DownloadsService } from './services/downloads.service';
import { ProjectExportService } from './services/project-export.service';

@Controller('projects/:id')
export class ExportsController {
  constructor(
    private readonly exports: ProjectExportService,
    private readonly downloads: DownloadsService,
  ) {}

  /** Sheets of one discipline and revision (`P02`) as a zip. */
  @Authorize('project.view')
  @Get('set')
  async set(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Query('disc') discipline: string | undefined,
    @Query('rev') revision: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await this.exports.serveSet(
      actor,
      id,
      discipline ?? '',
      revision ?? '',
      response,
    );
  }

  /** The whole project: models, sheets, documents, record, README and manifest. */
  @Authorize('project.view')
  @Get('folder')
  async folder(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    await this.exports.serveFolder(actor, id, response);
  }

  /** The browser confirms that a file arrived whole (spec RN-DOC-03); may archive the project. */
  @Authorize('project.view')
  @Post('downloads')
  @HttpCode(200)
  confirmDownload(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ConfirmDownloadDto,
  ): Promise<DownloadConfirmationResponse> {
    return this.downloads.confirm(actor, id, body);
  }
}
