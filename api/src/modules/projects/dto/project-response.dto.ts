import type { Plan, StagePhase } from '@domain';
import type {
  ProjectArchive,
  ProjectCancellation,
} from '../entities/project.entity';

export class PersonSummary {
  id!: string;
  name!: string;
  email!: string;
  phone!: string | null;
  role!: string;
}

export class StageResponse {
  phase!: StagePhase;
  startOn!: string;
  endOn!: string;
  realStartOn!: string | null;
  realEndOn!: string | null;
}

export class PhaseResponse {
  phase!: string;
  approvedAt!: string | null;
  approvalDueOn!: string | null;
  /** `refuse` while a request for adjustments is open (spec RN-APR-05). */
  responseAction!: string | null;
  responseNotes!: string | null;
}

export class AssignmentResponse {
  userId!: string;
  name!: string;
  role!: string;
}

export class ProjectResponse {
  id!: string;
  clientId!: string;
  proposalId!: string;
  worksite!: string;
  location!: string;
  plan!: Plan;
  areaM2!: number;
  startOn!: string;
  weeks!: number;
  /** Absent (not null) for anyone who may not see amounts (spec RN-VIS-04). */
  valueCents?: number;
  coordLimeira!: PersonSummary;
  /** Null until the client master names one ("coordenador a indicar", spec RN-CAD-06). */
  coordClient!: PersonSummary | null;
  /** Everyone assigned on the client side; only people who may manage them see the list. */
  assignments?: AssignmentResponse[];
  cancelled!: ProjectCancellation | null;
  archived!: ProjectArchive | null;
  fullDeliveryAt!: string | null;
  stages!: StageResponse[];
  phases!: PhaseResponse[];
  createdAt!: string;
  version!: number;
}

export class LogEntryResponse {
  id!: number;
  at!: string;
  side!: string;
  who!: string;
  kind!: string;
  text!: string;
}
