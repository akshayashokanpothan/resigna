import {
  FileText,
  Layers,
  Map,
  NotebookPen,
  Route,
  UserRound,
  type LucideIcon,
} from '@/shared/icons';

const ICONS: Record<string, LucideIcon> = {
  persona: UserRound,
  journey_map: Route,
  report: FileText,
  summary: NotebookPen,
  opportunity_map: Map,
};

/** The icon for an artifact type. */
export function ArtifactIcon({ type, size = 18 }: { type: string; size?: number }) {
  const Icon = ICONS[type] ?? Layers;
  return <Icon size={size} className="shrink-0 text-fg-secondary" aria-hidden="true" />;
}
