'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { artifactsService } from '../services/artifacts.service';
import type { PersonaDoc, PersonaDraftResult } from '../types/artifacts.types';

const keys = queryKeys.research;

/** Where the persona draft's AI run shows its steps. */
export const personaRunKey = (projectId: string) => `persona:${projectId}`;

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
        key: personaRunKey(projectId),
        title: 'Drafting a persona',
        url: `/api/ai/projects/${projectId}/persona`,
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
  const onError = (error: Error) =>
    toast.error('Could not save the persona. Please try again.', error);

  return {
    create: useMutation({
      mutationFn: (args: { doc: PersonaDoc; fromAI?: { runId: string } }) =>
        artifactsService().createPersona(
          projectId,
          need(),
          args.doc,
          args.fromAI ? 'ai' : 'human',
          args.fromAI?.runId,
        ),
      onSuccess: () => {
        settle();
        toast.success('Persona saved');
      },
      onError,
    }),
    save: useMutation({
      mutationFn: (args: { artifactId: string; doc: PersonaDoc }) =>
        artifactsService().saveVersion(args.artifactId, args.doc, 'human'),
      onSuccess: () => {
        settle();
        toast.success('Saved as a new version');
      },
      onError,
    }),
    restore: useMutation({
      mutationFn: (args: { artifactId: string; doc: PersonaDoc; version: number }) =>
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
        toast.success('Persona deleted');
      },
      onError: (error: Error) =>
        toast.error('Could not delete the persona. Please try again.', error),
    }),
  };
}
