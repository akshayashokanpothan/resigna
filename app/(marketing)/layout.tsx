import './marketing.css';
import type { ReactNode } from 'react';
import { Inter } from 'next/font/google';
import { ConsentBanner } from '@/modules/analytics';

/**
 * Marketing pages use Inter with its optical-size axis: body text gets the text cut and big
 * headlines automatically get the sharper "Display" cut. Alternate letterforms (single-storey a,
 * round quotes) give the look. Scoped here so the app's own type is untouched.
 */
const interOptical = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-inter-optical',
});

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={interOptical.variable}
      style={{
        fontFamily:
          'var(--font-inter-optical), var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif',
        fontOpticalSizing: 'auto',
        fontFeatureSettings: '"cv11", "ss03", "calt"',
      }}
    >
      {children}
      <ConsentBanner />
    </div>
  );
}
