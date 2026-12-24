/**
 * TanStack Query key factory.
 * Centralizes all query keys for consistent cache invalidation.
 */
export const queryKeys = {
  auth: {
    session: () => ['auth', 'session'] as const,
    user: () => ['auth', 'user'] as const,
  },
  agent: {
    runs: (workspaceId: string) => ['agent', 'runs', workspaceId] as const,
    run: (runId: string) => ['agent', 'run', runId] as const,
    review: (runId: string, step: string) => ['agent', 'run', runId, 'review', step] as const,
    plan: (studyId: string) => ['agent', 'plan', studyId] as const,
    quotes: (ids: string[]) => ['agent', 'quotes', ...ids] as const,
    tickets: (ids: string[]) => ['agent', 'tickets', ...ids] as const,
  },
  feedback: {
    reports: () => ['feedback', 'reports'] as const,
  },
  workspaces: {
    all: () => ['workspaces'] as const,
    detail: (id: string) => ['workspaces', id] as const,
    team: (id: string) => ['workspaces', id, 'team'] as const,
    billing: (id: string) => ['workspaces', id, 'billing'] as const,
    invoices: (id: string) => ['workspaces', id, 'invoices'] as const,
    invite: (token: string) => ['workspaces', 'invite', token] as const,
  },
  collaboration: {
    people: (projectId: string) => ['collaboration', projectId, 'people'] as const,
    access: (projectId: string) => ['collaboration', projectId, 'access'] as const,
    guestProjects: () => ['collaboration', 'guest-projects'] as const,
    invite: (token: string) => ['collaboration', 'invite', token] as const,
  },
  projects: {
    root: () => ['projects'] as const,
    all: (workspaceId: string) => ['projects', workspaceId] as const,
    detail: (id: string) => ['projects', 'detail', id] as const,
    deleteSummary: (id: string) => ['projects', 'delete-summary', id] as const,
    trash: (workspaceId: string) => ['projects', 'trash', workspaceId] as const,
  },
  research: {
    /** Everything research-related for one project; invalidate this after any write. */
    project: (projectId: string) => ['research', projectId] as const,
    counts: (projectId: string) => ['research', projectId, 'counts'] as const,
    transcriptionAllowance: (projectId: string) =>
      ['research', projectId, 'transcription-allowance'] as const,
    studies: (projectId: string) => ['research', projectId, 'studies'] as const,
    study: (projectId: string, studyId: string) =>
      ['research', projectId, 'study', studyId] as const,
    participants: (projectId: string) => ['research', projectId, 'participants'] as const,
    sources: (projectId: string, studyId?: string) =>
      ['research', projectId, 'sources', studyId ?? 'all'] as const,
    source: (projectId: string, sourceId: string) =>
      ['research', projectId, 'source', sourceId] as const,
    survey: (projectId: string, sourceId: string) =>
      ['research', projectId, 'survey', sourceId] as const,
    sourceNotes: (projectId: string, sourceId: string) =>
      ['research', projectId, 'source-notes', sourceId] as const,
    search: (workspaceId: string, term: string) => ['research-search', workspaceId, term] as const,
    knowledgeSearch: (workspaceId: string, term: string) =>
      ['research-search', workspaceId, term, 'knowledge'] as const,
    /** The Research page start screen (library overview). */
    library: (workspaceId: string) => ['research-library', workspaceId] as const,
    libraryBrowse: (workspaceId: string, kind: string) =>
      ['research-library', workspaceId, 'browse', kind] as const,
    createdDates: (ids: string) => ['research-library', 'dates', ids] as const,
    segments: (projectId: string, sourceId: string) =>
      ['research', projectId, 'segments', sourceId] as const,
    speakers: (projectId: string, sourceId: string) =>
      ['research', projectId, 'speakers', sourceId] as const,
    checkpoints: (projectId: string, sourceId: string) =>
      ['research', projectId, 'checkpoints', sourceId] as const,
    checkpointDiff: (projectId: string, checkpointId: string) =>
      ['research', projectId, 'checkpoint-diff', checkpointId] as const,
    sourceEvidence: (projectId: string, sourceId: string) =>
      ['research', projectId, 'evidence', 'source', sourceId] as const,
    participantEvidence: (projectId: string, participantId: string) =>
      ['research', projectId, 'evidence', 'participant', participantId] as const,
    evidenceUsage: (projectId: string, evidenceId: string) =>
      ['research', projectId, 'evidence-usage', evidenceId] as const,
    observations: (projectId: string) => ['research', projectId, 'observations'] as const,
    themes: (projectId: string) => ['research', projectId, 'themes'] as const,
    /** Observations made on a FigJam board, waiting for review (7c). */
    boardSuggestions: (projectId: string) => ['research', projectId, 'board-suggestions'] as const,
    insights: (projectId: string) => ['research', projectId, 'insights'] as const,
    opportunities: (projectId: string) => ['research', projectId, 'opportunities'] as const,
    decisions: (projectId: string) => ['research', projectId, 'decisions'] as const,
    insightRisks: (projectId: string) => ['research', projectId, 'insight-risks'] as const,
    artifacts: (projectId: string) => ['research', projectId, 'artifacts'] as const,
    artifact: (projectId: string, artifactId: string) =>
      ['research', projectId, 'artifact', artifactId] as const,
    artifactVersion: (projectId: string, versionId: string) =>
      ['research', projectId, 'artifact-version', versionId] as const,
    workspaceArtifacts: (workspaceId: string) => ['research', 'artifacts', workspaceId] as const,
    artifactShares: (projectId: string, artifactId: string) =>
      ['research', projectId, 'artifact-shares', artifactId] as const,
    findingsPages: (projectId: string) => ['research', projectId, 'findings-pages'] as const,
    findingsPage: (projectId: string, pageId: string) =>
      ['research', projectId, 'findings-page', pageId] as const,
    findingsView: (projectId: string, pageId: string, draft: boolean) =>
      ['research', projectId, 'findings-page', pageId, 'view', draft ? 'draft' : 'live'] as const,
    findingsShares: (projectId: string, pageId: string) =>
      ['research', projectId, 'findings-page', pageId, 'shares'] as const,
    findingsStats: (projectId: string, pageId: string) =>
      ['research', projectId, 'findings-page', pageId, 'stats'] as const,
    findingsReactions: (projectId: string, pageId: string) =>
      ['research', projectId, 'findings-page', pageId, 'reactions'] as const,
    brief: (projectId: string) => ['research', projectId, 'brief'] as const,
    plan: (projectId: string, studyId: string) => ['research', projectId, 'plan', studyId] as const,
    screener: (projectId: string, studyId: string) =>
      ['research', projectId, 'screener', studyId] as const,
    applicants: (projectId: string, studyId: string) =>
      ['research', projectId, 'applicants', studyId] as const,
    panel: (projectId: string) => ['research', projectId, 'panel'] as const,
    sessions: (projectId: string, studyId: string) =>
      ['research', projectId, 'sessions', studyId] as const,
    insightTickets: (projectId: string, insightId: string) =>
      ['research', projectId, 'insight-tickets', insightId] as const,
    signals: (projectId: string) => ['research', projectId, 'signals'] as const,
    related: (kind: string, id: string) => ['research', 'related', kind, id] as const,
    overview: (workspaceId: string) => ['research', 'overview', workspaceId] as const,
    outputsCount: (workspaceId: string) => ['research', 'outputs-count', workspaceId] as const,
    tags: (projectId: string) => ['research', projectId, 'tags'] as const,
    suggestions: (projectId: string, sourceId: string) =>
      ['research', projectId, 'suggestions', sourceId] as const,
    piiFlags: (projectId: string, sourceId: string) =>
      ['research', projectId, 'pii', sourceId] as const,
  },
  integrations: {
    tokens: () => ['integrations', 'tokens'] as const,
    device: (userCode: string) => ['integrations', 'device', userCode] as const,
    meetingConnections: () => ['integrations', 'meeting-connections'] as const,
    meetingSetup: () => ['integrations', 'meeting-setup'] as const,
    meetings: (connectionId: string, projectId: string) =>
      ['integrations', 'meetings', connectionId, projectId] as const,
    miroBoards: (connectionId: string) => ['integrations', 'miro-boards', connectionId] as const,
  },
} as const;
