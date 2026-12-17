import { Module } from '@nestjs/common';
import { ProjectsModule } from '@projects';
import { FinanceController } from './finance.controller';
import { FinanceReportService } from './services/finance-report.service';
import { MilestonesService } from './services/milestones.service';

@Module({
  imports: [ProjectsModule],
  controllers: [FinanceController],
  providers: [MilestonesService, FinanceReportService],
})
export class FinanceModule {}
