'use client';

import { useState } from 'react';
import { Trash2 } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { ErrorPage, NetworkError, NotFound, Unauthorized } from '@/shared/components/ErrorPage';
import { LoadingState } from '@/shared/components/LoadingState';
import {
  PropertyGroup,
  PropertyPanel,
  PropertyRow,
  PropertyStat,
} from '@/shared/components/PropertyPanel';
import { RetryButton } from '@/shared/components/RetryButton';
import { Block, Frame, State, StateRow } from '../shared-bits';

export function MoreComponents() {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <div className="mt-12 flex flex-col gap-12">
      <Block
        id="more-status"
        title="Environment markers"
        text="Pre-release builds say so in three places: a pill beside the logo, a thin amber strip across the top, and an early-access line under the browser bar. All use the warning colour, never the indigo accent."
      >
        <Frame title="Beta badge, strip and early-access notice">
          <div className="flex flex-col gap-4">
            <div className="relative overflow-hidden rounded-card border border-border">
              <div className="h-[3px] bg-warning" aria-hidden="true" />
              <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-1.5 type-caption text-fg-secondary">
                <p className="flex-1 text-center">
                  Resigna is in <span className="font-medium text-fg">early access</span>, so you
                  may meet rough edges. Found an issue?{' '}
                  <span className="font-medium text-accent-text underline underline-offset-2">
                    Report it
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 bg-canvas px-3 py-3">
                <span className="text-sm font-semibold">Resigna</span>
                <span className="inline-flex h-[18px] items-center rounded-pill border border-warning/40 bg-warning-subtle px-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-warning-text">
                  Beta
                </span>
              </div>
            </div>
          </div>
        </Frame>
      </Block>

      <Block
        id="more-detail"
        title="Property panel"
        text="The quiet column of labelled values beside a detail page. It is hidden below the xl breakpoint, where the key properties show inline instead; it is forced open here."
      >
        <Frame title="PropertyPanel · PropertyGroup · PropertyRow · PropertyStat">
          <PropertyPanel
            label="Example properties"
            className="flex w-80 max-w-full border border-border"
          >
            <PropertyGroup title="Details">
              <PropertyRow label="Status">
                <Badge tone="success" dot>
                  Active
                </Badge>
              </PropertyRow>
              <PropertyRow label="Owner">Akshay</PropertyRow>
              <PropertyRow label="Created">12 Dec 2026</PropertyRow>
            </PropertyGroup>
            <PropertyGroup title="Progress">
              <PropertyStat label="Sources" value="8" />
              <PropertyStat label="Insights" value="3" />
            </PropertyGroup>
          </PropertyPanel>
        </Frame>
      </Block>

      <Block
        id="more-errors"
        title="Error pages and retry"
        text="Whole-page errors name what happened and give one way forward. Each has an illustration, a heading, one sentence and, where it helps, Try again."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="NotFound" className="p-0">
            <NotFound resource="project" action={<Button size="sm">Back to projects</Button>} />
          </Frame>
          <Frame title="NetworkError" className="p-0">
            <NetworkError onRetry={() => undefined} />
          </Frame>
          <Frame title="Unauthorized" className="p-0">
            <Unauthorized />
          </Frame>
          <Frame title="ErrorPage (generic)" className="p-0">
            <ErrorPage
              title="Something went wrong"
              description="We couldn’t finish that. Try again, and tell us if it keeps happening."
              showRetry
              onRetry={() => undefined}
            />
          </Frame>
        </div>
        <Frame title="RetryButton">
          <StateRow>
            <State label="default">
              <RetryButton onClick={() => undefined} />
            </State>
            <State label="custom label">
              <RetryButton onClick={() => undefined} label="Reload evidence" />
            </State>
          </StateRow>
        </Frame>
      </Block>

      <Block
        id="more-loading"
        title="Loading states"
        text="Page and list loading is a skeleton shaped like the content, never a spinner."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="LoadingState · list" className="p-0">
            <LoadingState type="list" count={4} />
          </Frame>
          <Frame title="LoadingState · card">
            <LoadingState type="card" count={2} />
          </Frame>
        </div>
      </Block>

      <Block
        id="more-confirm"
        title="Confirm delete"
        text="Destructive actions ask once, name what will be lost, and use the danger button."
      >
        <Frame title="ConfirmDeleteDialog">
          <Button variant="danger" leadingIcon={Trash2} onClick={() => setConfirm(true)}>
            Delete participant
          </Button>
          <ConfirmDeleteDialog
            open={confirm}
            title="Delete participant?"
            description="This removes the participant and unlinks 14 quotes. You can’t undo this."
            confirmLabel="Delete participant"
            isPending={pending}
            onClose={() => setConfirm(false)}
            onConfirm={() => {
              setPending(true);
              setTimeout(() => {
                setPending(false);
                setConfirm(false);
              }, 900);
            }}
          />
        </Frame>
      </Block>
    </div>
  );
}
