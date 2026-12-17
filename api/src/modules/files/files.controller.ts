import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { FileResponse } from './dto/file-response.dto';
import { FileDownloadService } from './services/file-download.service';
import { FilesUploadService } from './services/files-upload.service';

@Controller('files')
export class FilesController {
  constructor(
    private readonly uploads: FilesUploadService,
    private readonly downloads: FileDownloadService,
  ) {}

  /** Multipart: the fields `purpose` and `projectId` or `proposalId` first, then the `file` part. */
  @Authorize('file.upload')
  @Post()
  @HttpCode(201)
  upload(
    @CurrentActor() actor: Actor,
    @Req() request: Request,
  ): Promise<FileResponse> {
    return this.uploads.receive(actor, request);
  }

  /** `?ver=1` opens it in the viewer and is not counted as a download. */
  @Authorize('file.read')
  @Get(':id')
  async download(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Query('ver') view: string | undefined,
    @Headers('range') range: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await this.downloads.serve(actor, id, view === '1', range, response);
  }
}
