/**
 * Route constants.
 * Never hardcode route strings in components.
 * Always import from here.
 */
export const ROUTES = {
  home: '/',
  overview: '/overview',
  /** R-Agent: ask about your research (Basic: keyword search with cited quotes). */
  agent: (question?: string) => (question ? `/agent?q=${encodeURIComponent(question)}` : '/agent'),
  /** One R-Agent run: its steps, log, reviews and result (10a). */
  agentRun: (runId: string) => `/agent/runs/${runId}`,
  /** The plan for a study, read before a run starts. */
  agentPlan: (projectId: string, studyId: string) =>
    `/agent/runs/new?project=${projectId}&study=${studyId}`,
  login: '/login',
  signup: '/signup',
  /** Ask for a password reset email. */
  forgotPassword: '/forgot-password',
  /** Choose a new password after opening the reset email link. */
  resetPassword: '/reset-password',
  landing: '/landing',
  /** Public pages served on the landing host (no sign-in). */
  privacy: '/privacy',
  terms: '/terms',
  figjamHelp: '/figjam',
  features: '/features',
  pricing: '/pricing',
  about: '/about',
  integrationsInfo: '/integrations',
  agentInfo: '/resigna-agent',
  changelog: '/changelog',
  docs: '/docs',
  forTeams: '/for-teams',
  forStudents: '/for-students',
  support: '/support',
  lens: '/lens',
  /** Public design-system site (landing host). */
  design: '/design',
  projects: '/projects',
  /** Projects deleted in the last 30 days (migration 0028). */
  projectsTrash: '/projects?view=trash',
  project: (
    id: string,
    tab?:
      | 'overview'
      | 'studies'
      | 'sources'
      | 'participants'
      | 'panel'
      | 'observations'
      | 'themes'
      | 'insights'
      | 'opportunities'
      | 'decisions'
      | 'artifacts'
      | 'findings',
  ) => (tab ? `/projects/${id}?tab=${tab}` : `/projects/${id}`),
  study: (projectId: string, studyId: string) => `/projects/${projectId}/studies/${studyId}`,
  source: (projectId: string, sourceId: string, evidenceId?: string) =>
    `/projects/${projectId}/sources/${sourceId}${evidenceId ? `?evidence=${evidenceId}` : ''}`,
  artifact: (projectId: string, artifactId: string) =>
    `/projects/${projectId}/artifacts/${artifactId}`,
  artifacts: '/artifacts',
  /** A Findings page in the app (editor for researchers, reader for viewers). */
  findingsPage: (projectId: string, pageId: string) => `/projects/${projectId}/findings/${pageId}`,
  /** The public address of a published Findings page (token link). */
  findings: (token: string) => `/f/${token}`,
  /** A read-only link anyone can open (6d). */
  shared: (token: string) => `/s/${token}`,
  /** The print layout of an artifact, for Save as PDF (6d). */
  artifactPrint: (projectId: string, artifactId: string) =>
    `/print/projects/${projectId}/artifacts/${artifactId}`,
  participant: (projectId: string, participantId: string) =>
    `/projects/${projectId}/participants/${participantId}`,
  research: (query?: string) => (query ? `/research?q=${encodeURIComponent(query)}` : '/research'),
  settings: '/settings',
  settingsSection: (tab: string) => `/settings?tab=${tab}`,
  designSystem: '/design-system',
  /** Where a person approves a plugin sign-in (7a): type the code, or open it with the code. */
  connect: '/connect',
  connectCode: (userCode: string) => `/connect/${encodeURIComponent(userCode)}`,
} as const;
