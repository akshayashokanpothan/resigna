import type { Metadata } from 'next';
import { DesignSystemReference } from '@/app/(shell)/design-system/DesignSystemReference';
import { DocHeader } from '../DocHeader';
import { MoreComponents } from './MoreComponents';
import { ButtonPlayground } from '../_home/ButtonPlayground';

export const metadata: Metadata = { title: 'Components' };

export default function ComponentsPage() {
  return (
    <>
      <DocHeader eyebrow="Components" title="Every component, every state">
        <p>
          These are the real components from the app, not screenshots. Hover, focus, type and open
          them. Hover, focus and pending states are also pinned side by side so they can be reviewed
          at a glance.
        </p>
      </DocHeader>
      <ButtonPlayground />
      <DesignSystemReference parts={['components']} showHeader={false} />
      <MoreComponents />
    </>
  );
}
