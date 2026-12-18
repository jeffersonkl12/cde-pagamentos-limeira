import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { CreateNoteDto, ReplyNoteDto } from './dto/note-requests.dto';
import { NoteResponse } from './dto/note-response.dto';
import { ImportBcfDto, ImportBcfResponse } from './dto/bcf.dto';
import { BcfExportService } from './services/bcf-export.service';
import { BcfImportService } from './services/bcf-import.service';
import { NotesService } from './services/notes.service';

@Controller()
export class NotesController {
  constructor(
    private readonly notes: NotesService,
    private readonly bcfExport: BcfExportService,
    private readonly bcfImport: BcfImportService,
  ) {}

  /** The notes of the project as a BCF 2.1 file (spec RN-NOT-11). */
  @Authorize('note.write')
  @Get('projects/:id/notes/bcf')
  async exportBcf(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.bcfExport.export(actor, id);
    response.status(200);
    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.name}"`,
    );
    response.setHeader('Content-Length', String(file.content.length));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.end(file.content);
  }

  /** Turns the topics of an uploaded BCF file into notes (spec RN-NOT-11). */
  @Authorize('note.write')
  @Post('projects/:id/notes/bcf')
  importBcf(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ImportBcfDto,
  ): Promise<ImportBcfResponse> {
    return this.bcfImport.import(actor, id, body);
  }

  @Authorize('project.view')
  @Get('projects/:id/notes')
  list(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<NoteResponse[]> {
    return this.notes.list(actor, id);
  }

  @Authorize('note.write')
  @Post('projects/:id/notes')
  create(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CreateNoteDto,
  ): Promise<NoteResponse> {
    return this.notes.create(actor, id, body);
  }

  @Authorize('note.write')
  @Post('notes/:id/replies')
  reply(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() body: ReplyNoteDto,
  ): Promise<NoteResponse> {
    return this.notes.reply(actor, id, body);
  }

  @Authorize('note.write')
  @Post('notes/:id/address')
  @HttpCode(200)
  address(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<NoteResponse> {
    return this.notes.address(actor, id);
  }

  @Authorize('note.write')
  @Post('notes/:id/close')
  @HttpCode(200)
  close(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<NoteResponse> {
    return this.notes.close(actor, id);
  }
}
