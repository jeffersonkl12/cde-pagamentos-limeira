import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import {
  ConferDocumentDto,
  CreateDocumentDto,
  DocumentFilesDto,
} from './dto/document-requests.dto';
import { DocumentResponse } from './dto/document-response.dto';
import { DocumentsService } from './services/documents.service';

@Controller('projects/:id/documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Authorize('project.view')
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<DocumentResponse[]> {
    return this.documents.list(actor, id);
  }

  @Authorize('document.write')
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CreateDocumentDto,
  ): Promise<DocumentResponse> {
    return this.documents.create(actor, id, body);
  }

  /** Delivers a pending document or sends a new revision (the client only after a return). */
  @Authorize('document.write')
  @Post(':code/files')
  addFiles(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('code') code: string,
    @Body() body: DocumentFilesDto,
  ): Promise<DocumentResponse> {
    return this.documents.addFiles(actor, id, code, body);
  }

  @Authorize('document.confer')
  @Post(':code/confer')
  @HttpCode(200)
  confer(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('code') code: string,
    @Body() body: ConferDocumentDto,
  ): Promise<DocumentResponse> {
    return this.documents.confer(actor, id, code, body);
  }
}
