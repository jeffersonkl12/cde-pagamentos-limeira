import { Module } from '@nestjs/common';
import { ProjectsModule } from '@projects';
import { StagesModule } from '@stages';
import { NotesController } from './notes.controller';
import { NotesQueryService } from './services/notes-query.service';
import { NotesService } from './services/notes.service';

@Module({
  imports: [ProjectsModule, StagesModule],
  controllers: [NotesController],
  providers: [NotesService, NotesQueryService],
})
export class NotesModule {}
