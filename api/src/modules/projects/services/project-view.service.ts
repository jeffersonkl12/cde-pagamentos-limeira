import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Actor, Clock, can, hundredthsToArea } from '@domain';
import {
  AssignmentResponse,
  PersonSummary,
  PhaseResponse,
  ProjectResponse,
  ResponsibleResponse,
  StageResponse,
} from '../dto/project-response.dto';
import type { ProjectEntity } from '../entities/project.entity';

interface PersonRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
}

interface StageRow {
  phase: StageResponse['phase'];
  start_on: string;
  end_on: string;
  real_start_on: string | null;
  real_end_on: string | null;
}

interface PhaseRow {
  phase: string;
  approved_at: Date | null;
  approval_due_on: string | null;
  response_action: string | null;
  response_notes: string | null;
}

/** The first stage starts on its own day: nothing else would set it (spec RN-PRJ-02). */
export function effectiveRealStart(
  row: StageRow,
  ord: number,
  today: string,
): string | null {
  if (row.real_start_on !== null) {
    return row.real_start_on;
  }
  return ord === 0 && row.start_on <= today ? row.start_on : null;
}

@Injectable()
export class ProjectViewService {
  constructor(private readonly clock: Clock) {}

  async build(
    manager: EntityManager,
    actor: Actor,
    project: ProjectEntity,
  ): Promise<ProjectResponse> {
    const today = this.clock.today();
    const stages: StageRow[] = await manager.query(
      `SELECT phase, start_on::text, end_on::text, real_start_on::text, real_end_on::text
         FROM project_stages WHERE project_id = $1 ORDER BY ord`,
      [project.id],
    );
    const phases: PhaseRow[] = await manager.query(
      `SELECT phase, approved_at, approval_due_on::text, response_action, response_notes
         FROM project_phases WHERE project_id = $1
         ORDER BY array_position(ARRAY['preliminary','conceptual','basic','executive'], phase)`,
      [project.id],
    );
    const limeira = await this.person(manager, project.coordLimeiraId);
    const coordinators: { user_id: string }[] = await manager.query(
      `SELECT user_id FROM project_assignments WHERE project_id = $1 AND role = 'coord'`,
      [project.id],
    );
    const coordId = coordinators[0]?.user_id;

    const response = new ProjectResponse();
    response.id = project.id;
    response.clientId = project.clientId;
    response.proposalId = project.proposalId;
    response.worksite = project.worksite;
    response.location = project.location;
    response.plan = project.plan;
    response.areaM2 = hundredthsToArea(project.areaHundredths);
    response.startOn = project.startOn;
    response.weeks = project.weeks;
    if (can(actor, 'amount.view', { clientId: project.clientId })) {
      response.valueCents = project.valueCents;
    }
    response.coordLimeira = limeira;
    response.coordClient =
      coordId === undefined ? null : await this.person(manager, coordId);
    // Who sees the people of the company also sees what each one does here.
    if (
      actor.side === 'limeira' ||
      can(actor, 'clientUser.view', { clientId: project.clientId })
    ) {
      const rows: { user_id: string; name: string; role: string }[] =
        await manager.query(
          `SELECT a.user_id, u.name, a.role FROM project_assignments a JOIN users u ON u.id = a.user_id
          WHERE a.project_id = $1 ORDER BY a.role, u.name`,
          [project.id],
        );
      response.assignments = rows.map((row) => {
        const item = new AssignmentResponse();
        item.userId = row.user_id;
        item.name = row.name;
        item.role = row.role;
        return item;
      });
    }
    if (actor.side === 'limeira') {
      response.responsibles = await this.responsibles(manager, project.id);
    }
    response.cancelled = project.cancelled;
    response.archived = project.archived;
    response.fullDeliveryAt = project.fullDeliveryAt?.toISOString() ?? null;
    response.stages = stages.map((row, index) => {
      const item = new StageResponse();
      item.phase = row.phase;
      item.startOn = row.start_on;
      item.endOn = row.end_on;
      item.realStartOn = effectiveRealStart(row, index, today);
      item.realEndOn = row.real_end_on;
      return item;
    });
    response.phases = phases.map((row) => {
      const item = new PhaseResponse();
      item.phase = row.phase;
      item.approvedAt = row.approved_at?.toISOString() ?? null;
      item.approvalDueOn = row.approval_due_on;
      item.responseAction = row.response_action;
      item.responseNotes = row.response_notes;
      return item;
    });
    response.createdAt = project.createdAt.toISOString();
    response.version = project.version;
    return response;
  }

  private responsibles(
    manager: EntityManager,
    projectId: string,
  ): Promise<ResponsibleResponse[]> {
    return manager.query(
      `SELECT discipline, COALESCE(user_id, designer_id) AS "authorId", name, registration
         FROM project_responsibles WHERE project_id = $1
         ORDER BY array_position(ARRAY['ARQ','EST','HID','ELE'], discipline)`,
      [projectId],
    );
  }

  private async person(
    manager: EntityManager,
    id: string,
  ): Promise<PersonSummary> {
    const rows: PersonRow[] = await manager.query(
      `SELECT id, name, email::text AS email, phone, role FROM users WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    const person = new PersonSummary();
    person.id = id;
    person.name = row?.name ?? '';
    person.email = row?.email ?? '';
    person.phone = row?.phone ?? null;
    person.role = row?.role ?? '';
    return person;
  }
}
