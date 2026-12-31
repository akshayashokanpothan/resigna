import { APP_NAME, LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';

const link = (path: string) => new URL(path, LANDING_URL).href;

/** Settings > About: who makes Resigna, and where to read more. */
export function AboutSettings() {
  return (
    <div className="space-y-6">
      <div className="rounded-card border border-border bg-surface p-6">
        <p className="type-body-sm text-fg-secondary">Researched, designed and developed by</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-fg">
          <a
            href="https://akshayashokanpothan.com"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-control underline-offset-4 hover:underline focus-ring"
          >
            Akshay Ashokan Pothan
          </a>
        </p>
        <p className="mt-3 type-body-sm text-fg-secondary">
          {APP_NAME} turns qualitative research into evidence-backed design decisions.
        </p>
      </div>
      {/* TEST ONLY (Lens company-standards check): deliberate slips. Do not merge. */}
      <div
        data-testid="lens-standards-test-block"
        className="flex items-center gap-[5px] rounded-[3px] border border-[#ff00aa] bg-[#222222] px-[11px] py-[6px]"
      >
        <button type="button" className="h-5 w-5 bg-[#ff00aa]" />
        <img src="/logo.png" width={40} height={40} />
        <span className="text-[#555555] text-[11px]" style={{ fontWeight: 650 }}>
          Slow-moving note in very low contrast
        </span>
      </div>
      <ul className="divide-y divide-border rounded-card border border-border bg-surface">
        {[
          ['Website', link('/')],
          ['What is new', link(ROUTES.changelog)],
          ['Privacy', link(ROUTES.privacy)],
          ['Terms', link(ROUTES.terms)],
        ].map(([label, href]) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-5 py-3 type-body-sm text-fg hover:bg-layer-hover focus-ring"
            >
              {label}
              <span aria-hidden="true" className="text-fg-secondary">
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
