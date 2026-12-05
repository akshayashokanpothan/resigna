import type { IssueCategory, IssuePriority, IssueStatus } from '../domain/feedback.domain';

export interface IssueReport {
  id: string;
  refNumber: number;
  category: IssueCategory;
  priority: IssuePriority;
  status: IssueStatus;
  title: string;
  description: string;
  screenshotCount: number;
  pageUrl: string | null;
  createdAt: string;
}

export interface NewIssueReport {
  workspaceId: string | null;
  category: IssueCategory;
  priority: IssuePriority;
  title: string;
  description: string;
  screenshots: File[];
  pageUrl: string;
  userAgent: string;
  releaseChannel: 'ga' | 'beta';
}
