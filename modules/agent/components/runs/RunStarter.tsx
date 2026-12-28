'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Newspaper } from '@/shared/icons';
import { useStudies } from '@/modules/research';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Field } from '@/shared/components/Field';
import { Select } from '@/shared/components/Input';
import { ROUTES } from '@/shared/constants/routes';

interface RunStarterProps {
  projects: { projectId: string; projectName: string }[];
}

/** A goal for R-Agent: pick the study, then read the plan. Nothing runs from here. */
export function RunStarter({ projects }: RunStarterProps) {
  const router = useRouter();
  const [picked, setPicked] = useState('');
  const [study, setStudy] = useState('');
  const projectId = picked || projects[0]?.projectId || '';
  const studies = useStudies(projectId);
  const list = studies.data ?? [];
  const studyId = list.some((s) => s.id === study) ? study : (list[0]?.id ?? '');
  const none = studies.isSuccess && list.length === 0;

  return (
    <Card padding="sm" className="w-full">
      <div className="flex gap-3">
        <Newspaper size={16} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h3 className="text-[13px] font-medium text-fg">Prepare findings</h3>
            <p className="text-xs text-fg-secondary">
              From raw interviews to a draft findings page. It stops for you before anything is kept
              or sent.
            </p>
          </div>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (studyId) router.push(ROUTES.agentPlan(projectId, studyId));
            }}
          >
            <div className="min-w-0 flex-1">
              <Field label="Project">
                <Select value={projectId} onChange={(e) => setPicked(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.projectName}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="min-w-0 flex-1">
              <Field label="Study">
                <Select
                  value={studyId}
                  onChange={(e) => setStudy(e.target.value)}
                  disabled={list.length === 0}
                >
                  {list.length === 0 && (
                    <option value="">
                      {none ? 'No studies yet' : studies.isError ? 'Could not load' : 'Loading…'}
                    </option>
                  )}
                  {list.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button type="submit" variant="secondary" trailingIcon={ArrowRight} disabled={!studyId}>
              See the plan
            </Button>
          </form>
          {none && (
            <p className="text-xs text-fg-secondary">
              This project has no studies. Add one with an interview, then come back.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
