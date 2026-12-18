import { Module } from '@nestjs/common';
import { FilesModule } from '@files';
import { ProjectsModule } from '@projects';
import { StagesModule } from '@stages';
import { NotesController } from './notes.controller';
import { BcfExportService } from './services/bcf-export.service';
import { BcfImportService } from './services/bcf-import.service';
import { NotesQueryService } from './services/notes-query.service';
import { NotesService } from './services/notes.service';

@Module({
  imports: [ProjectsModule, StagesModule, FilesModule],
  controllers: [NotesController],
  providers: [
    NotesService,
    NotesQueryService,
    BcfExportService,
    BcfImportService,
  ],
})
export class NotesModule {}
