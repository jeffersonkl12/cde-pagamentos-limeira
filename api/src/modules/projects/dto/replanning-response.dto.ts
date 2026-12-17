export class ReplanningStageResponse {
  phase!: string;
  startOn!: string;
  endOn!: string;
  newStartOn!: string;
  newEndOn!: string;
}

export class ReplanningResponse {
  id!: string;
  projectId!: string;
  status!: string;
  reason!: string;
  proposedBy!: string;
  proposedAt!: string;
  /** The decision is due this many business days after the request (spec RN-PRJ-03). */
  decisionDueOn!: string;
  stages!: ReplanningStageResponse[];
  endBefore!: string;
  endAfter!: string;
  asksAcknowledgement!: boolean;
  decidedAt!: string | null;
  answer!: string | null;
  acknowledgement!: { by: string; at: string } | null;
}
