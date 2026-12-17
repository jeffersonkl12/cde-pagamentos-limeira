import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig, IntegrationMode } from '@config';
import { FilesModule } from '@files';
import { ProjectsModule } from '@projects';
import { ProposalsModule } from '@proposals';
import { ContractingController } from './contracting.controller';
import { ChargeEntity } from './entities/charge.entity';
import { ContractEntity } from './entities/contract.entity';
import { InstallmentEntity } from './entities/installment.entity';
import { PaymentReceiptEntity } from './entities/payment-receipt.entity';
import { PaymentGateway } from './services/payment-gateway';
import {
  ManualPaymentGateway,
  SimulatedPaymentGateway,
} from './services/payment-gateways.service';
import { ContractViewService } from './services/contract-view.service';
import { ContractService } from './services/contract.service';
import { ContractingService } from './services/contracting.service';
import { InstallmentsService } from './services/installments.service';
import { ProjectStartService } from './services/project-start.service';

@Module({
  imports: [
    ProposalsModule,
    ProjectsModule,
    FilesModule,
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
    ManualPaymentGateway,
    SimulatedPaymentGateway,
    {
      provide: PaymentGateway,
      inject: [AppConfig, ManualPaymentGateway, SimulatedPaymentGateway],
      useFactory: (
        config: AppConfig,
        manual: ManualPaymentGateway,
        simulated: SimulatedPaymentGateway,
      ): PaymentGateway =>
        config.paymentMode === IntegrationMode.Simulated ? simulated : manual,
    },
  ],
  exports: [ContractingService],
})
export class ContractingModule {}
