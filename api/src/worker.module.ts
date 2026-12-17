import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { JobsModule } from '@jobs';
import { AppModule } from './app.module';

/** The worker: the whole application without the HTTP listener, plus the scheduler. */
@Module({
  imports: [AppModule, ScheduleModule.forRoot(), JobsModule],
})
export class WorkerModule {}
