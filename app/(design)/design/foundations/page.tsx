import type { Metadata } from 'next';
import { DesignSystemReference } from '@/app/(shell)/design-system/DesignSystemReference';
import { DocHeader } from '../DocHeader';
import { FoundationsExtras } from './FoundationsExtras';

export const metadata: Metadata = { title: 'Foundations' };

export default function FoundationsPage() {
  return (
    <>
      <DocHeader eyebrow="Foundations" title="Colour, type, space and motion">
        <p>
          Three tiers of tokens: primitives (brand values, only in <code>globals.css</code>),
          semantic tokens (what components use) and component variants. Swatches follow the theme
          you pick in the header, and contrast ratios are measured live.
        </p>
      </DocHeader>
      <DesignSystemReference parts={['foundations']} showHeader={false} />
      <FoundationsExtras />
    </>
  );
}
