'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import type { PanelPerson, PanelPersonInput } from '../types/panel.types';

const COLUMNS =
  'id, project_id, name, email, segment, notes, contact_status, last_contacted_at, participant_id, created_at';

type Row = Record<string, unknown>;

function mapRow(r: Row): PanelPerson {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    name: r.name as string,
    email: r.email as string,
    segment: (r.segment as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    contactStatus: r.contact_status as PanelPerson['contactStatus'],
    lastContactedAt: (r.last_contacted_at as string | null) ?? null,
    participantId: (r.participant_id as string | null) ?? null,
    createdAt: r.created_at as string,
  };
}

function toRow(projectId: string, createdBy: string, i: PanelPersonInput) {
  return {
    project_id: projectId,
    created_by: createdBy,
    name: i.name,
    email: i.email,
    segment: i.segment,
    notes: i.notes,
    contact_status: i.contactStatus,
  };
}

/** The panel is only readable by editors (RLS); viewers get an empty list. */
export function usePanel(projectId: string) {
  return useQuery({
    queryKey: queryKeys.research.panel(projectId),
    queryFn: async () => {
      const { data, error } = await createBrowserSupabaseClient()
        .from('panel_people')
        .select(COLUMNS)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as Row[]).map(mapRow);
    },
    enabled: !!projectId,
  });
}

function failure(error: unknown): string {
  const e = error as { message?: string; code?: string } | null;
  if (e?.message?.includes('panel_limit')) {
    return 'The Free plan keeps up to 25 people per project. Upgrade to add more.';
  }
  if (e?.code === '23505') return 'That email is already on the panel.';
  return 'Could not save. Please try again.';
}

export function useSavePerson(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { id?: string; userId: string; input: PanelPersonInput }) => {
      const supabase = createBrowserSupabaseClient();
      const row = toRow(projectId, args.userId, args.input);
      const { error } = args.id
        ? await supabase
            .from('panel_people')
            .update({
              name: row.name,
              email: row.email,
              segment: row.segment,
              notes: row.notes,
              contact_status: row.contact_status,
            })
            .eq('id', args.id)
        : await supabase.from('panel_people').insert(row);
      if (error) throw error;
    },
    onSuccess: (_d, args) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.panel(projectId) });
      toast.success(args.id ? 'Person updated' : 'Person added');
    },
    onError: (error) => toast.error(failure(error), error),
  });
}

/** Adds many people at once. Returns how many were saved. */
export function useImportPeople(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { userId: string; people: PanelPersonInput[] }) => {
      const { error } = await createBrowserSupabaseClient()
        .from('panel_people')
        .insert(args.people.map((p) => toRow(projectId, args.userId, p)));
      if (error) throw error;
      return args.people.length;
    },
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.panel(projectId) });
      toast.success(`${count} ${count === 1 ? 'person' : 'people'} added`);
    },
    onError: (error) => toast.error(failure(error), error),
  });
}

export function useRemovePerson(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createBrowserSupabaseClient()
        .from('panel_people')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.panel(projectId) });
      toast.success('Person removed from the panel');
    },
    onError: (error) => toast.error('Could not remove the person. Please try again.', error),
  });
}
