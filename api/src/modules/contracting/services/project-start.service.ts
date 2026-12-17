import { Injectable } from '@nestjs/common';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService, uniqueViolation } from '@database';
import { Actor } from '@domain';
import { ProjectResponse, ProjectsService } from '@projects';
import { StartProjectDto } from '../dto/start-project.dto';
import { ContractViewService } from './contract-view.service';
import { ContractingService } from './contracting.service';

/** Starting the project, the last step of the contracting (spec RN-CTR-10). */
@Injectable()
export class ProjectStartService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly contracting: ContractingService,
    private readonly view: ContractViewService,
    private readonly projects: ProjectsService,
    private readonly audit: AuditService,
  ) {}

  async start(
    actor: Actor,
    id: string,
    input: StartProjectDto,
  ): Promise<ProjectResponse> {
    try {
      return await this.transactions.run(async (manager) => {
        const proposal = await this.contracting.openContracting(
          manager,
          actor,
          id,
        );
        const contract = await this.view.build(manager, proposal);
        if (contract.stage !== 'start' || proposal.plan === null) {
          throw new DomainError('conflict', { rule: 'RN-CTR-10' });
        }
        const weeks = input.weeks ?? weeksOf(proposal.content);
        const project = await this.projects.create(manager, actor, {
          code: input.code,
          clientId: proposal.clientId,
          proposalId: proposal.id,
          worksite: proposal.worksite,
          location: proposal.location,
          plan: proposal.plan,
          areaHundredths: proposal.areaHundredths,
          valueCents: contract.valueCents,
          startOn: input.startOn,
          weeks,
          coordLimeiraId: input.coordLimeiraId,
          coordClientId: input.coordClientId,
        });
        proposal.projectId = project.id;
        await manager.save(proposal);
        await this.audit.record(manager, {
          type: 'contract.project_started',
          summary: 'Project started from the contract',
          entity: 'contract',
          entityId: id,
          clientId: proposal.clientId,
          details: { projectId: project.id },
        });
        await this.contracting.notify(manager, proposal, 'project_started', {
          projectId: project.id,
        });
        return this.projects.present(manager, actor, project);
      });
    } catch (error) {
      if (uniqueViolation(error) !== undefined) {
        throw new DomainError('conflict', {
          rule: 'RN-CTR-10',
          details: { fields: [{ field: 'code', rules: ['taken'] }] },
        });
      }
      throw error;
    }
  }
}

/** The duration the proposal's content asks for, when it is a sensible number of weeks. */
function weeksOf(content: {
  readonly [key: string]: unknown;
}): number | undefined {
  const weeks = content.weeks;
  return typeof weeks === 'number' && Number.isInteger(weeks)
    ? weeks
    : undefined;
}
