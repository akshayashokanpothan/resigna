import type { Metadata } from 'next';
import { ExternalLink } from '@/shared/icons';
import { DocHeader } from '../DocHeader';

export const metadata: Metadata = { title: 'Figma library' };

const FILE_KEY = 'cRvHjFBXJoSxgRuY4eLmAj';
const FILE_URL = `https://www.figma.com/design/${FILE_KEY}/Trace-Design-System-for-Resigna`;
// Figma Embed Kit 2.0. Visitors see the file only if it is shared as "anyone with the link can view".
const EMBED_URL = `https://embed.figma.com/design/${FILE_KEY}/Trace-Design-System-for-Resigna?embed-host=resigna-trace&theme=dark&page-selector=true`;

export default function FigmaPage() {
  return (
    <>
      <DocHeader eyebrow="Figma library" title="The same system, in Figma">
        <p>
          Variables, styles and components from the Trace library. Switch pages inside the frame,
          and pan or zoom to look closer.
        </p>
      </DocHeader>

      <div className="overflow-hidden rounded-card border border-border bg-surface">
        <iframe
          src={EMBED_URL}
          title="Resigna Trace Figma library"
          className="block h-[70vh] min-h-[420px] w-full"
          loading="lazy"
          allowFullScreen
        />
      </div>

      <p className="mt-4 type-body">
        <a
          href={FILE_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-sm text-accent-text focus-ring hover:underline"
        >
          Open in Figma
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </p>
    </>
  );
}
