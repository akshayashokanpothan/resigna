import type { TicketStage } from '../domain/ticket';

export interface InsightTicket {
  id: string;
  projectId: string;
  insightId: string;
  tool: 'linear' | 'jira';
  externalId: string;
  /** Readable key such as AIN-12. */
  identifier: string | null;
  url: string;
  title: string;
  stateName: string | null;
  stage: TicketStage;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface LinearTeamOption {
  id: string;
  key: string;
  name: string;
}
