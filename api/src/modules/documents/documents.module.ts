import { Module } from '@nestjs/common';
import { FilesModule } from '@files';
import { ProjectsModule } from '@projects';
import { ExportsController } from './exports.controller';
import { DownloadsService } from './services/downloads.service';
import { ProjectExportService } from './services/project-export.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './services/documents.service';

@Module({
  imports: [ProjectsModule, FilesModule],
  controllers: [DocumentsController, ExportsController],
  providers: [DocumentsService, DownloadsService, ProjectExportService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
