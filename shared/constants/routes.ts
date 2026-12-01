/**
 * Route constants.
 * Never hardcode route strings in components.
 * Always import from here.
 */
export const ROUTES = {
  home: '/',
  overview: '/overview',
  login: '/login',
  signup: '/signup',
  landing: '/landing',
  projects: '/projects',
  project: (
    id: string,
    tab?:
      | 'overview'
      | 'studies'
      | 'sources'
      | 'participants'
      | 'observations'
      | 'themes'
      | 'insights'
      | 'opportunities'
      | 'decisions'
      | 'artifacts',
  ) => (tab ? `/projects/${id}?tab=${tab}` : `/projects/${id}`),
  study: (projectId: string, studyId: string) => `/projects/${projectId}/studies/${studyId}`,
  source: (projectId: string, sourceId: string, evidenceId?: string) =>
    `/projects/${projectId}/sources/${sourceId}${evidenceId ? `?evidence=${evidenceId}` : ''}`,
  artifact: (projectId: string, artifactId: string) =>
    `/projects/${projectId}/artifacts/${artifactId}`,
  artifacts: '/artifacts',
  participant: (projectId: string, participantId: string) =>
    `/projects/${projectId}/participants/${participantId}`,
  research: (query?: string) => (query ? `/research?q=${encodeURIComponent(query)}` : '/research'),
  settings: '/settings',
  settingsSection: (tab: string) => `/settings?tab=${tab}`,
  designSystem: '/design-system',
} as const;
