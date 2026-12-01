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
      <ul>
        <li>
          <strong>Move things freely.</strong> {APP_NAME} owns the words; you own the layout.
          Stickies you move stay where you put them when the board refreshes.
        </li>
        <li>
          <strong>Deleted stickies stay deleted</strong> until you choose{' '}
          <strong>Put back removed stickies</strong>. Deleting a sticky never deletes anything in{' '}
          {APP_NAME}.
        </li>
        <li>
          <strong>Copies are yours.</strong> A copied sticky becomes an ordinary FigJam sticky and
          isn&apos;t updated.
        </li>
        <li>
          <strong>Updates arrive while the plugin is open.</strong> It checks {APP_NAME} every few
          seconds, or choose <strong>Update now</strong>. Close and reopen it to catch up later.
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
          It reads only the project you pick and sends back only the positions of the stickies and
          sections it placed. It doesn&apos;t read the rest of your file.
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
