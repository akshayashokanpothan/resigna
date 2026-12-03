'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { useWorkspaceChoiceStore } from '@/stores/workspace.store';
import { teamErrorMessage } from '../domain/team-errors';
import { teamService } from '../services/team.service';
import type { InviteRole } from '../types/workspace.types';

/** People, open invitations and the plan's place count for a workspace. */
export function useTeam(workspaceId: string | undefined, canManage: boolean) {
  return useQuery({
    queryKey: queryKeys.workspaces.team(workspaceId ?? ''),
    enabled: !!workspaceId,
    queryFn: async () => {
      const [members, invites, people] = await Promise.all([
        teamService().members(workspaceId!),
        canManage ? teamService().invites(workspaceId!) : Promise.resolve([]),
        teamService().people(workspaceId!),
      ]);
      return { members, invites, people };
    },
  });
}

interface InviteResult {
  inviteId?: string;
  link: string;
  emailed: boolean;
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error ?? 'Request failed');
  return data;
}

export function useTeamActions(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.team(workspaceId ?? '') });
  const onError = (error: Error) => toast.error(teamErrorMessage(error.message), error);

  return {
    invite: useMutation({
      mutationFn: (input: { email: string; role: InviteRole }) =>
        postJson<InviteResult>(`/api/workspaces/${workspaceId}/invites`, input),
      onSuccess: refresh,
    }),
    resend: useMutation({
      mutationFn: (inviteId: string) =>
        postJson<InviteResult>(`/api/workspaces/invites/${inviteId}/resend`),
      onSuccess: (result) => {
        refresh();
        toast.success(
          result.emailed ? 'Invitation sent again' : 'New link ready',
          result.emailed
            ? undefined
            : { description: 'Email is not set up; copy the link instead.' },
        );
      },
      onError,
    }),
    revoke: useMutation({
      mutationFn: (inviteId: string) => teamService().revokeInvite(inviteId),
      onSuccess: () => {
        refresh();
        toast.success('Invitation cancelled');
      },
      onError,
    }),
    setRole: useMutation({
      mutationFn: (input: { userId: string; role: InviteRole }) =>
        teamService().setRole(workspaceId!, input.userId, input.role),
      onSuccess: () => {
        refresh();
        toast.success('Role updated');
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (userId: string) => teamService().remove(workspaceId!, userId),
      onSuccess: () => {
        refresh();
        toast.success('Removed from the workspace');
      },
      onError,
    }),
    leave: useMutation({
      mutationFn: (userId: string) => teamService().remove(workspaceId!, userId),
      onSuccess: () => {
        // Back to their own workspace.
        useWorkspaceChoiceStore.getState().setActiveWorkspaceId(null);
        void queryClient.invalidateQueries();
        toast.success('You left the workspace');
      },
      onError,
    }),
    transfer: useMutation({
      mutationFn: (userId: string) => teamService().transferOwnership(workspaceId!, userId),
      onSuccess: () => {
        refresh();
        void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces.all() });
        toast.success('Ownership handed over. You are now an admin.');
      },
      onError,
    }),
  };
}

/** The invite page: what the link is for, and joining. */
export function useInvitePreview(token: string) {
  return useQuery({
    queryKey: queryKeys.workspaces.invite(token),
    queryFn: () => teamService().preview(token),
    retry: false,
  });
}

export function useAcceptInvite(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => teamService().accept(token),
    onSuccess: async (workspaceId) => {
      useWorkspaceChoiceStore.getState().setActiveWorkspaceId(workspaceId);
      await queryClient.invalidateQueries();
    },
  });
}
