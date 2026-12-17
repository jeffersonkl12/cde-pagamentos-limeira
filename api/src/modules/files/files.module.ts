import { Module } from '@nestjs/common';
import { IdentityModule } from '@identity';
import { ProjectsModule } from '@projects';
import { FilesController } from './files.controller';
import { FileAccessService } from './services/file-access.service';
import { FileScanService } from './services/file-scan.service';
import { FileMaintenanceService } from './services/file-maintenance.service';
import { FileDownloadService } from './services/file-download.service';
import { FileStorage } from './services/file-storage';
import { FilesUploadService } from './services/files-upload.service';
import { FilesService } from './services/files.service';
import { LocalFileStorage } from './services/local-file-storage.service';
import { UploadPolicy } from './services/upload-policy.service';

@Module({
  imports: [ProjectsModule, IdentityModule],
  controllers: [FilesController],
  providers: [
    FilesService,
    FilesUploadService,
    FileDownloadService,
    FileAccessService,
    FileMaintenanceService,
    FileScanService,
    UploadPolicy,
    { provide: FileStorage, useClass: LocalFileStorage },
  ],
  exports: [
    FilesService,
    FileStorage,
    FileAccessService,
    FileMaintenanceService,
    FileScanService,
  ],
})
export class FilesModule {}
