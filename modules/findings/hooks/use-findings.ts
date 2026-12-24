'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { findingsService } from '../services/findings.service';
import type { FindingsBlock, IntroAi, ReactionKind } from '../types/findings.types';

const keys = queryKeys.research;

export function useFindingsPages(projectId: string) {
  return useQuery({
    queryKey: keys.findingsPages(projectId),
    queryFn: () => findingsService().list(projectId),
    enabled: !!projectId,
  });
}

export function useFindingsPage(projectId: string, pageId: string) {
  return useQuery({
    queryKey: keys.findingsPage(projectId, pageId),
    queryFn: () => findingsService().get(pageId),
    enabled: !!pageId,
  });
}

/** The page as a reader sees it. draft = the author's preview (editors only). */
export function useFindingsView(projectId: string, pageId: string, draft: boolean, enabled = true) {
  return useQuery({
    queryKey: keys.findingsView(projectId, pageId, draft),
    queryFn: () => findingsService().view(pageId, draft),
    enabled: enabled && !!pageId,
  });
}

export function useFindingsShares(projectId: string, pageId: string, enabled = true) {
  return useQuery({
    queryKey: keys.findingsShares(projectId, pageId),
    queryFn: () => findingsService().listShares(pageId),
    enabled: enabled && !!pageId,
  });
}

export function useFindingsStats(projectId: string, pageId: string, enabled = true) {
  return useQuery({
    queryKey: keys.findingsStats(projectId, pageId),
    queryFn: () => findingsService().stats(pageId),
    enabled: enabled && !!pageId,
  });
}

export function useFindingsReactions(
  projectId: string,
  pageId: string,
  userId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: [...keys.findingsReactions(projectId, pageId), userId ?? ''],
    queryFn: () => findingsService().reactions(pageId, userId),
    enabled: enabled && !!pageId,
  });
}

export function useFindingsActions(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  const settle = (pageId?: string) => {
    void queryClient.invalidateQueries({ queryKey: keys.findingsPages(projectId) });
    if (pageId) {
      void queryClient.invalidateQueries({ queryKey: keys.findingsPage(projectId, pageId) });
    }
  };
  const onError = (message: string) => (error: Error) => toast.error(message, error);

  return {
    create: useMutation({
      mutationFn: (title: string) => {
        if (!userId)
          throw new Error('Your session is still loading. Please try again in a moment.');
        return findingsService().create(projectId, userId, title);
      },
      onSuccess: () => settle(),
      onError: onError('Could not create the page. Please try again.'),
    }),
    save: useMutation({
      mutationFn: (args: {
        pageId: string;
        title: string;
        intro: string | null;
        introAi: IntroAi | null;
        blocks: FindingsBlock[];
      }) =>
        findingsService().save(args.pageId, {
          title: args.title,
          intro: args.intro,
          introAi: args.introAi,
          blocks: args.blocks,
        }),
      onSuccess: (_d, args) => {
        settle(args.pageId);
        void queryClient.invalidateQueries({
          queryKey: keys.findingsView(projectId, args.pageId, true),
        });
        toast.success('Draft saved');
      },
      onError: onError('Could not save the page. Please try again.'),
    }),
    publish: useMutation({
      mutationFn: (pageId: string) => findingsService().publish(pageId),
      onSuccess: (_d, pageId) => {
        settle(pageId);
        void queryClient.invalidateQueries({
          queryKey: keys.findingsView(projectId, pageId, false),
        });
        toast.success('Published. Readers now see this version.');
      },
      onError: onError('Could not publish the page. Please try again.'),
    }),
    unpublish: useMutation({
      mutationFn: (pageId: string) => findingsService().unpublish(pageId),
      onSuccess: (_d, pageId) => {
        settle(pageId);
        void queryClient.invalidateQueries({ queryKey: keys.findingsShares(projectId, pageId) });
        toast.success('Unpublished. Every link is off.');
      },
      onError: onError('Could not unpublish the page. Please try again.'),
    }),
    remove: useMutation({
      mutationFn: (pageId: string) => findingsService().remove(pageId),
      onSuccess: () => {
        settle();
        toast.success('Page deleted');
      },
      onError: onError('Could not delete the page. Please try again.'),
    }),
  };
}

export function useFindingsShareActions(projectId: string, pageId: string) {
  const queryClient = useQueryClient();
  const settle = () =>
    void queryClient.invalidateQueries({ queryKey: keys.findingsShares(projectId, pageId) });
  return {
    create: useMutation({
      mutationFn: (args: { expiresInDays: number | null; passcode: string | null }) =>
        findingsService().createShare(
          pageId,
          args.expiresInDays
            ? new Date(Date.now() + args.expiresInDays * 86_400_000).toISOString()
            : null,
          args.passcode,
        ),
      onSuccess: settle,
      onError: (error: Error) => toast.error('Could not create the link. Please try again.', error),
    }),
    revoke: useMutation({
      mutationFn: (shareId: string) => findingsService().revokeShare(shareId),
      onSuccess: () => {
        settle();
        toast.success('Link turned off');
      },
      onError: (error: Error) =>
        toast.error('Could not turn the link off. Please try again.', error),
    }),
  };
}

export function useReact(projectId: string, pageId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { blockId: string; kind: ReactionKind | null }) =>
      findingsService().react(pageId, args.blockId, args.kind),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: keys.findingsReactions(projectId, pageId) }),
    onError: (error: Error) => toast.error('Could not save your mark. Please try again.', error),
  });
}
