import { Module } from '@nestjs/common';
import { FilesModule } from '@files';
import { NotificationsModule } from '@notifications';
import { ProjectsModule } from '@projects';
import { StagesModule } from '@stages';
import { ApprovalRemindersService } from './services/approval-reminders.service';
import { JobRunner } from './services/job-runner.service';
import { JobsService } from './services/jobs.service';

/** Imported only by the worker process: the api instances never schedule anything. */
@Module({
  imports: [ProjectsModule, StagesModule, FilesModule, NotificationsModule],
  providers: [JobRunner, ApprovalRemindersService, JobsService],
  exports: [JobRunner, ApprovalRemindersService, JobsService],
})
export class JobsModule {}
