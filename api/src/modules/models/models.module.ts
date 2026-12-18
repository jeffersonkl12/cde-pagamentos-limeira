import { Module } from '@nestjs/common';
import { FilesModule } from '@files';
import { ModelsController } from './models.controller';
import { ConversionQueue } from './services/conversion-queue.service';
import { FragmentsService } from './services/fragments.service';

@Module({
  imports: [FilesModule],
  controllers: [ModelsController],
  providers: [ConversionQueue, FragmentsService],
  exports: [ConversionQueue],
})
export class ModelsModule {}
