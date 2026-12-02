import type { Metadata } from 'next';
import { APP_NAME, APP_URL, LANDING_URL, SUPPORT_EMAIL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { PublicPage } from '../PublicPage';

export const metadata: Metadata = {
  title: 'Resigna for FigJam',
  description:
    'Place your Resigna themes, observations and quotes on a FigJam board, with every sticky linked back to its evidence.',
};

/**
 * Help page for the FigJam plugin, served publicly on the landing host at /figjam.
 * The Figma Community listing links here for setup and use (a Figma review requirement).
 */
export default function FigjamHelpPage() {
  const signUpUrl = new URL(ROUTES.signup, APP_URL).href;
  const privacyUrl = new URL(ROUTES.privacy, LANDING_URL).href;

  return (
    <PublicPage title={`${APP_NAME} for FigJam`}>
      <p>
        The {APP_NAME} plugin places a research project on a FigJam board: each theme becomes a
        section, each observation a yellow sticky, and the quotes behind it blue stickies with the
        participant code and a link back to the source in {APP_NAME}. While the plugin is open, the
        board stays up to date with {APP_NAME}.
      </p>

      <h2>What you need</h2>
      <ul>
        <li>
          A free {APP_NAME} account. <a href={signUpUrl}>Create one here</a>.
        </li>
        <li>
          A project in {APP_NAME} with at least one accepted observation. Themes are optional;
          observations without a theme go into a &ldquo;Not in a theme yet&rdquo; section.
        </li>
        <li>A FigJam board you can edit.</li>
      </ul>

      <h2>Get started</h2>
      <ol>
        <li>In FigJam, open the plugin: Resources → Plugins → {APP_NAME}.</li>
        <li>
          Choose <strong>Sign in with {APP_NAME}</strong>. A {APP_NAME} page opens in your browser
          with a short code. Check it matches the code in the plugin, then choose{' '}
          <strong>Allow</strong>.
        </li>
        <li>Back in FigJam, pick a project, and optionally a single study.</li>
        <li>
          Choose <strong>Place on this page</strong>. The plugin adds the sections and stickies and
          remembers which project this page of the board is linked to.
        </li>
      </ol>

      <h2>Working with the board</h2>
      <p>
        The board and {APP_NAME} stay in step both ways while the plugin is open. It compares them
        every few seconds, or choose <strong>Update now</strong>.
      </p>
      <ul>
        <li>
          <strong>Move things freely.</strong> {APP_NAME} owns the words; you own the layout.
          Stickies you move stay where you put them.
        </li>
        <li>
          <strong>Sort on the board.</strong> Moving an observation into another theme&apos;s
          section moves it to that theme in {APP_NAME}; Alt-drag adds it to both. Renaming a section
          renames the theme.
        </li>
        <li>
          <strong>New ideas wait for review.</strong> A new section you name, or a new sticky in a
          section, arrives in {APP_NAME} as a suggestion under Themes (&ldquo;From FigJam&rdquo;)
          for you to accept or dismiss. Nothing is accepted automatically.
        </li>
        <li>
          <strong>Evidence is protected.</strong> Quotes and consent never change from FigJam, and
          the words of accepted observations are put back if edited on the board.
        </li>
        <li>
          <strong>Deleting is safe.</strong> Deleting a sticky only takes it off the board, never
          out of {APP_NAME}. <strong>Put back removed stickies</strong> brings them back.
        </li>
      </ul>

      <h2>Your data</h2>
      <ul>
        <li>
          The plugin only connects to {APP_NAME} ({new URL(APP_URL).host}), over HTTPS.
        </li>
        <li>
          Quotes from participants who withdrew consent, quotes from sources marked sensitive, and
          dismissed quotes never leave {APP_NAME}.
        </li>
        <li>
          It reads only the project you pick, and on the board only the sections and stickies on the
          page you linked. It sends back their positions and the changes listed above, nothing else
          from your file.
        </li>
        <li>
          Disconnect it any time in {APP_NAME} under Settings → Integrations. Read the full{' '}
          <a href={privacyUrl}>privacy policy</a>.
        </li>
      </ul>

      <h2>Troubleshooting</h2>
      <ul>
        <li>
          <strong>&ldquo;You were signed out&rdquo;</strong>: sign in again; tokens expire, and
          disconnecting in Settings → Integrations ends them straight away.
        </li>
        <li>
          <strong>Nothing to place</strong>: accept some observations in the project first.
          Suggested and draft observations aren&apos;t placed.
        </li>
        <li>
          <strong>Couldn&apos;t reach {APP_NAME}</strong>: the plugin needs an internet connection;
          it doesn&apos;t work offline.
        </li>
      </ul>

      {SUPPORT_EMAIL ? (
        <>
          <h2>Help</h2>
          <p>
            Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </p>
        </>
      ) : null}
    </PublicPage>
  );
}
