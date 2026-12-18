import { Module } from '@nestjs/common';
import { FilesModule } from '@files';
import {
  ConversionRunner,
  ConverterHeartbeat,
  IfcConverter,
  ModelsModule,
} from '@models';
import { AppModule } from './app.module';

/** The converter: the application without the HTTP listener, plus the loop that converts IFC models. */
@Module({
  imports: [AppModule, FilesModule, ModelsModule],
  providers: [ConversionRunner, IfcConverter, ConverterHeartbeat],
})
export class ConverterModule {}
