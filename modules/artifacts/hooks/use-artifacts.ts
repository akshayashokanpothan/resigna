'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { artifactsService } from '../services/artifacts.service';
import { templateOf } from '../domain/templates';
import type {
  ArtifactDoc,
  ArtifactDraftResult,
  PersonaDraftResult,
  TemplateType,
} from '../types/artifacts.types';

const keys = queryKeys.research;

/** Where an artifact draft's AI run shows its steps. */
export const artifactRunKey = (projectId: string) => `artifact-draft:${projectId}`;

export function useArtifacts(projectId: string) {
  return useQuery({
    queryKey: keys.artifacts(projectId),
    queryFn: () => artifactsService().listForProject(projectId),
    enabled: !!projectId,
  });
}

export function useWorkspaceArtifacts(workspaceId: string | undefined) {
  return useQuery({
    queryKey: keys.workspaceArtifacts(workspaceId ?? ''),
    queryFn: () => artifactsService().listForWorkspace(workspaceId!),
    enabled: !!workspaceId,
  });
}

export function useArtifact(projectId: string, artifactId: string | undefined) {
  return useQuery({
    queryKey: keys.artifact(projectId, artifactId ?? ''),
    queryFn: () => artifactsService().get(artifactId!),
    enabled: !!projectId && !!artifactId,
  });
}

export function useArtifactVersion(projectId: string, versionId: string | null | undefined) {
  return useQuery({
    queryKey: keys.artifactVersion(projectId, versionId ?? ''),
    queryFn: () => artifactsService().getVersion(versionId!),
    enabled: !!versionId,
  });
}

/** Asks the AI for a persona draft from accepted insights; nothing is saved. */
export function useDraftPersona(projectId: string) {
  return useMutation({
    mutationFn: () =>
      runAIStream<PersonaDraftResult>({
        key: artifactRunKey(projectId),
        title: 'Drafting a persona',
        url: `/api/ai/projects/${projectId}/persona`,
      }),
  });
}

/** Asks the AI for a journey map, report, summary or opportunity map draft; nothing is saved. */
export function useDraftArtifact(projectId: string) {
  return useMutation({
    mutationFn: (type: Exclude<TemplateType, 'persona'>) =>
      runAIStream<ArtifactDraftResult>({
        key: artifactRunKey(projectId),
        title: `Drafting ${templateOf(type).article}`,
        url: `/api/ai/projects/${projectId}/artifacts/draft`,
        body: { type },
      }),
  });
}

export function useArtifactActions(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
    void queryClient.invalidateQueries({ queryKey: ['research', 'artifacts'] });
  };
  const need = () => {
    if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
    return userId;
  };
  const onError = (error: Error) => toast.error('Could not save. Please try again.', error);

  return {
    create: useMutation({
      mutationFn: (args: { doc: ArtifactDoc; fromAI?: { runId: string } }) =>
        artifactsService().create(
          projectId,
          need(),
          args.doc,
          args.fromAI ? 'ai' : 'human',
          args.fromAI?.runId,
        ),
      onSuccess: (_id, args) => {
        settle();
        toast.success(`${templateOf(args.doc.type).label} saved`);
      },
      onError,
    }),
    save: useMutation({
      mutationFn: (args: { artifactId: string; doc: ArtifactDoc }) =>
        artifactsService().saveVersion(args.artifactId, args.doc, 'human'),
      onSuccess: () => {
        settle();
        toast.success('Saved as a new version');
      },
      onError,
    }),
    restore: useMutation({
      mutationFn: (args: { artifactId: string; doc: ArtifactDoc; version: number }) =>
        artifactsService().saveVersion(args.artifactId, args.doc, 'human', {
          restoredFrom: args.version,
        }),
      onSuccess: (_id, args) => {
        settle();
        toast.success(`Version ${args.version} restored as a new version`);
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (artifactId: string) => artifactsService().remove(artifactId),
      onSuccess: () => {
        settle();
        toast.success('Deleted');
      },
      onError: (error: Error) => toast.error('Could not delete it. Please try again.', error),
    }),
  };
}

/** The artifact's read-only links (6d). */
export function useArtifactShares(projectId: string, artifactId: string, enabled = true) {
  return useQuery({
    queryKey: keys.artifactShares(projectId, artifactId),
    queryFn: () => artifactsService().listShares(artifactId),
    enabled: enabled && !!artifactId,
  });
}

export function useArtifactShareActions(
  projectId: string,
  artifactId: string,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const settle = () =>
    void queryClient.invalidateQueries({ queryKey: keys.artifactShares(projectId, artifactId) });
  return {
    create: useMutation({
      mutationFn: (expiresInDays: number | null) => {
        if (!userId)
          throw new Error('Your session is still loading. Please try again in a moment.');
        const expiresAt = expiresInDays
          ? new Date(Date.now() + expiresInDays * 86_400_000).toISOString()
          : null;
        return artifactsService().createShare(projectId, artifactId, userId, expiresAt);
      },
      onSuccess: () => {
        settle();
        toast.success('Link created');
      },
      onError: (error: Error) => toast.error('Could not create the link. Please try again.', error),
    }),
    revoke: useMutation({
      mutationFn: (shareId: string) => artifactsService().revokeShare(shareId),
      onSuccess: () => {
        settle();
        toast.success('Link turned off');
      },
      onError: (error: Error) =>
        toast.error('Could not turn the link off. Please try again.', error),
    }),
  };
}
