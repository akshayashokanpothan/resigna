'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/modules/auth';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { collaborationErrorMessage } from '../domain/collaboration-errors';
import { collaborationService } from '../services/collaboration.service';
import type { AccessPeriod, GuestRole } from '../types/collaboration.types';

/** Everyone who works in the project (members and guests), for author chips and filters. */
export function useProjectPeople(projectId: string | undefined) {
  const { user } = useCurrentUser();
  const query = useQuery({
    queryKey: queryKeys.collaboration.people(projectId ?? ''),
    enabled: !!projectId,
    staleTime: 60_000,
    retry: false,
    // Chips are decoration: if the list can't load (access just ended), show the page without them.
    queryFn: () =>
      collaborationService()
        .people(projectId!)
        .catch(() => []),
  });
  return { ...query, people: query.data ?? [], me: user?.id ?? null };
}

/** Guests and open invitations (owners and admins). */
export function useProjectAccess(projectId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.collaboration.access(projectId ?? ''),
    enabled: !!projectId && enabled,
    queryFn: () => collaborationService().access(projectId!),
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

export function useGuestActions(projectId: string | undefined) {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.collaboration.access(projectId ?? ''),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.collaboration.people(projectId ?? ''),
    });
  };
  const onError = (error: Error) => toast.error(collaborationErrorMessage(error.message), error);

  return {
    invite: useMutation({
      mutationFn: (input: { email: string; role: GuestRole; period: AccessPeriod }) =>
        postJson<InviteResult>(`/api/projects/${projectId}/guests`, input),
      onSuccess: refresh,
    }),
    extend: useMutation({
      mutationFn: (input: {
        userId: string;
        change: { addDays?: number; until?: string; clear?: boolean };
      }) => collaborationService().extend(projectId!, input.userId, input.change),
      onSuccess: () => {
        refresh();
        toast.success('Access updated');
      },
      onError,
    }),
    setRole: useMutation({
      mutationFn: (input: { userId: string; role: GuestRole }) =>
        collaborationService().setRole(projectId!, input.userId, input.role),
      onSuccess: () => {
        refresh();
        toast.success('Role updated');
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (userId: string) => collaborationService().remove(projectId!, userId),
      onSuccess: () => {
        refresh();
        toast.success('Access removed');
      },
      onError,
    }),
    revokeInvite: useMutation({
      mutationFn: (inviteId: string) => collaborationService().revokeInvite(inviteId),
      onSuccess: () => {
        refresh();
        toast.success('Invitation cancelled');
      },
      onError,
    }),
  };
}

/** Projects shared with me as a guest (the sidebar's "Shared with you"). */
export function useMyGuestProjects() {
  return useQuery({
    queryKey: queryKeys.collaboration.guestProjects(),
    staleTime: 60_000,
    queryFn: () => collaborationService().myGuestProjects(),
  });
}

export function useGuestInvitePreview(token: string) {
  return useQuery({
    queryKey: queryKeys.collaboration.invite(token),
    queryFn: () => collaborationService().invitePreview(token),
    retry: false,
  });
}

export function useAcceptGuestInvite(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => collaborationService().acceptInvite(token),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
}
