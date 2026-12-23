import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DesignShell } from './DesignShell';

export const metadata: Metadata = {
  title: { default: 'Resigna Trace design system', template: '%s · Resigna Trace' },
  description:
    'Tokens, components, patterns and brand assets behind Resigna. Light and dark, built to WCAG 2.2 AA.',
  // Trace has its own node-T favicon, so its tabs stand apart from the Resigna app.
  icons: {
    icon: [
      { url: '/brand/icons/trace/favicon.ico', sizes: '48x48' },
      { url: '/brand/icons/trace/favicon.svg', type: 'image/svg+xml' },
      { url: '/brand/icons/trace/icon-32.png', type: 'image/png', sizes: '32x32' },
    ],
    apple: '/brand/icons/trace/apple-icon-180.png',
  },
};

export default function DesignLayout({ children }: { children: ReactNode }) {
  return <DesignShell>{children}</DesignShell>;
}
