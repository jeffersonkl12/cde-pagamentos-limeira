import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { ProjectResponse } from '@projects';
import { ApproveProposalDto } from '@proposals';
import { ContractResponse } from './dto/contract-response.dto';
import {
  CancelContractingDto,
  RequestContractChangeDto,
  ResendContractDto,
  SendContractDto,
  ReturnReceiptDto,
  SubmitReceiptDto,
} from './dto/contracting-actions.dto';
import { StartProjectDto } from './dto/start-project.dto';
import { ContractService } from './services/contract.service';
import { ContractingService } from './services/contracting.service';
import { InstallmentsService } from './services/installments.service';
import { ProjectStartService } from './services/project-start.service';

/** Routes of a proposal's contracting. Every one is scoped by the proposal id, so a client only reaches its own. */
@Controller('proposals/:id')
export class ContractingController {
  constructor(
    private readonly contracting: ContractingService,
    private readonly contracts: ContractService,
    private readonly installments: InstallmentsService,
    private readonly projectStart: ProjectStartService,
  ) {}

  @Authorize('proposal.approve')
  @Post('approve')
  @HttpCode(200)
  approve(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ApproveProposalDto,
  ): Promise<ContractResponse> {
    return this.contracting.approve(actor, id, body);
  }

  @Authorize('proposal.view')
  @Get('contract')
  get(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<ContractResponse> {
    return this.contracting.get(actor, id);
  }

  @Authorize('contract.manage')
  @Post('contract/send')
  @HttpCode(200)
  send(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: SendContractDto,
  ): Promise<ContractResponse> {
    return this.contracts.send(actor, id, body.fileId);
  }

  @Authorize('contract.manage')
  @Post('contract/resend')
  @HttpCode(200)
  resend(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: ResendContractDto,
  ): Promise<ContractResponse> {
    return this.contracts.resend(actor, id, body.reason, body.fileId);
  }

  @Authorize('contract.sign')
  @Post('contract/request-change')
  @HttpCode(200)
  requestChange(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: RequestContractChangeDto,
  ): Promise<ContractResponse> {
    return this.contracts.requestChange(actor, id, body.text);
  }

  @Authorize('contract.manage')
  @Post('contract/signatories/:signatoryId/confirm')
  @HttpCode(200)
  confirmSignature(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('signatoryId') signatoryId: string,
  ): Promise<ContractResponse> {
    return this.contracts.confirmSignature(actor, id, signatoryId);
  }

  @Authorize('contract.manage')
  @Post('contracting/cancel')
  @HttpCode(200)
  cancel(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: CancelContractingDto,
  ): Promise<ContractResponse> {
    return this.contracting.cancel(actor, id, body.reason);
  }

  @Authorize('project.start')
  @Post('start-project')
  startProject(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() body: StartProjectDto,
  ): Promise<ProjectResponse> {
    return this.projectStart.start(actor, id, body);
  }

  @Authorize('receipt.submit')
  @Post('installments/:n/receipts')
  submitReceipt(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Body() body: SubmitReceiptDto,
  ): Promise<ContractResponse> {
    return this.installments.submitReceipt(
      actor,
      id,
      n,
      body.note,
      body.fileId,
    );
  }

  @Authorize('payment.manage')
  @Post('installments/:n/receipts/:receiptId/confirm')
  @HttpCode(200)
  confirmReceipt(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Param('receiptId') receiptId: string,
  ): Promise<ContractResponse> {
    return this.installments.confirmReceipt(actor, id, n, receiptId);
  }

  @Authorize('payment.manage')
  @Post('installments/:n/receipts/:receiptId/return')
  @HttpCode(200)
  returnReceipt(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Param('receiptId') receiptId: string,
    @Body() body: ReturnReceiptDto,
  ): Promise<ContractResponse> {
    return this.installments.returnReceipt(
      actor,
      id,
      n,
      receiptId,
      body.reason,
    );
  }

  @Authorize('payment.manage')
  @Post('installments/:n/mark-paid')
  @HttpCode(200)
  markPaid(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
  ): Promise<ContractResponse> {
    return this.installments.markPaid(actor, id, n);
  }

  /** A new charge for an installment whose charge fell due unpaid (spec RN-FIN-03). */
  @Authorize('payment.manage')
  @Post('installments/:n/charge')
  @HttpCode(200)
  reissueCharge(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
  ): Promise<ContractResponse> {
    return this.installments.reissueCharge(actor, id, n);
  }
}
