import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjectsModule } from '@projects';
import { ProposalsModule } from '@proposals';
import { ContractingController } from './contracting.controller';
import { ChargeEntity } from './entities/charge.entity';
import { ContractEntity } from './entities/contract.entity';
import { InstallmentEntity } from './entities/installment.entity';
import { PaymentReceiptEntity } from './entities/payment-receipt.entity';
import { ContractViewService } from './services/contract-view.service';
import { ContractService } from './services/contract.service';
import { ContractingService } from './services/contracting.service';
import { InstallmentsService } from './services/installments.service';
import { ProjectStartService } from './services/project-start.service';

@Module({
  imports: [
    ProposalsModule,
    ProjectsModule,
    TypeOrmModule.forFeature([
      ContractEntity,
      InstallmentEntity,
      ChargeEntity,
      PaymentReceiptEntity,
    ]),
  ],
  controllers: [ContractingController],
  providers: [
    ContractingService,
    ContractService,
    InstallmentsService,
    ContractViewService,
    ProjectStartService,
  ],
  exports: [ContractingService],
})
export class ContractingModule {}
