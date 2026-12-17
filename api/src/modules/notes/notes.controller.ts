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
import { CreateNoteDto, ReplyNoteDto } from './dto/note-requests.dto';
import { NoteResponse } from './dto/note-response.dto';
import { NotesService } from './services/notes.service';

@Controller()
export class NotesController {
  constructor(private readonly notes: NotesService) {}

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
