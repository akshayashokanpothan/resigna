import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DesignShell } from './DesignShell';

export const metadata: Metadata = {
  title: { default: 'Resigna Trace design system', template: '%s · Resigna Trace' },
  description:
    'Tokens, components, patterns and brand assets behind Resigna. Light and dark, built to WCAG 2.2 AA.',
};

export default function DesignLayout({ children }: { children: ReactNode }) {
  return <DesignShell>{children}</DesignShell>;
}
