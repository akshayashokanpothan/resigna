import type { Metadata } from 'next';
import { APP_NAME, APP_URL, SUPPORT_EMAIL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { PublicPage } from '../PublicPage';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: `How ${APP_NAME} and the ${APP_NAME} FigJam plugin handle your research data.`,
};

/**
 * Plain-language privacy policy, served publicly on the landing host at /privacy.
 * Figma's plugin review asks every plugin that processes user data to link one.
 * Keep it in step with what the product does; have it reviewed before a paid launch.
 */
export default function PrivacyPage() {
  return (
    <PublicPage title="Privacy policy" updated="Last updated 21 December 2026">
      <p>
        {APP_NAME} helps UX researchers turn interviews, notes and other research into evidence,
        themes and design outputs. This page explains what we store, why, who helps us run the
        service, and the choices you have. It covers the {APP_NAME} web app and the {APP_NAME}{' '}
        plugin for FigJam.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your email address, your name if you add one, and the
          workspaces you belong to.
        </li>
        <li>
          <strong>Google or Microsoft sign-in:</strong> if you choose &ldquo;Continue with
          Google&rdquo; or &ldquo;Continue with Microsoft&rdquo;, that company shares only your
          name, email address and profile picture with us, to create and sign in to your account. We
          never see your Google or Microsoft password, and sign-in gives us no access to your email,
          files, calendar or contacts.
        </li>
        <li>
          <strong>Your research:</strong> the projects, studies, sources, transcripts, quotes,
          participants, observations, themes, insights and outputs you or your team add.
          Participants are shown by a code you choose, not by their name, unless you type their name
          yourself.
        </li>
        <li>
          <strong>Consent:</strong> each participant&apos;s consent status. Quotes from people who
          withdrew consent, and sources you mark as sensitive, are hidden from AI features, exports,
          share links and the FigJam plugin.
        </li>
        <li>
          <strong>Integrations:</strong> when you connect the FigJam plugin or create a personal
          token, we store a one-way hash of the token (never the token itself), its permissions, its
          expiry and when it was last used. For a FigJam board we store which sticky or section
          matches which item in {APP_NAME}, and where it sits on the board.
        </li>
        <li>
          <strong>Basic service logs:</strong> request times, errors and rate-limit counters, kept
          so we can keep the service running and secure.
        </li>
      </ul>

      <h2>Usage analytics</h2>
      <p>
        On the live service we measure how {APP_NAME} is used, so we can fix confusing screens. We
        run this ourselves; it does not use advertising or third-party tracking tools.
      </p>
      <ul>
        <li>
          <strong>What we record:</strong> which page was opened (ids are replaced by a
          placeholder), where on the screen you clicked, repeated rapid clicks, how far you
          scrolled, your device type, and the time. In the app this is linked to your account so we
          can see how one person moves through the product.
        </li>
        <li>
          <strong>What we never record:</strong> anything you type, the text of your research, page
          content, screen recordings, or the words on a button or link.
        </li>
        <li>
          <strong>Website:</strong> we record nothing until you press Accept on the banner. If you
          decline, or your browser sends Do Not Track, nothing is recorded.
        </li>
        <li>
          <strong>In the app:</strong> you can switch usage data off in Settings → Preferences. Do
          Not Track is also respected.
        </li>
        <li>
          <strong>Who sees it:</strong> only the {APP_NAME} owner, in a private admin panel. We keep
          usage events for as long as the service runs, and when you delete your account its events
          are deleted with it.
        </li>
      </ul>

      <h2>What we don&apos;t do</h2>
      <ul>
        <li>We don&apos;t sell your data or use it for advertising.</li>
        <li>We don&apos;t use your research to train AI models.</li>
        <li>
          We don&apos;t share the information we receive from Google or Microsoft sign-in with
          anyone, and use it only to run your account.
        </li>
        <li>
          Audio you transcribe on the free plan is transcribed on your own device; the recording is
          not uploaded for transcription.
        </li>
      </ul>

      <h2>The FigJam plugin</h2>
      <p>
        The plugin only talks to {APP_NAME} at <a href={APP_URL}>{new URL(APP_URL).host}</a>, over
        HTTPS. You sign in by approving a short code in your browser; the plugin then keeps an
        access token in Figma&apos;s storage on your computer. It reads the themes, observations and
        consent-safe quotes of the project you pick and places them on the board. From the page you
        linked, it sends back the positions of sections and stickies, theme names, moves between
        themes, and the text of new sections and stickies, which arrive as suggestions for you to
        review. Every change made from a board is logged in {APP_NAME}. It does not read other pages
        or files, and it does not send your board to anyone other than {APP_NAME}. You can
        disconnect it at any time in {APP_NAME} under Settings → Integrations, which stops it
        working straight away.
      </p>

      <h2>Who helps us run {APP_NAME}</h2>
      <p>We use a small number of providers to host and run the service:</p>
      <ul>
        <li>
          Supabase, for the database, sign-in and file storage (hosted on secure cloud
          infrastructure).
        </li>
        <li>Vercel, for hosting the web app and the plugin API.</li>
        <li>Resend, for sign-in and notification emails.</li>
        <li>Inngest, for running background jobs.</li>
        <li>
          An AI model provider, only when you use AI features that need one. The free plan uses{' '}
          {APP_NAME} Basic, which runs on our own servers without an outside AI provider. Paid plans
          (including the trial) run on Motif, our AI engine, which is built on Sarvam (India), so
          text that passes your consent rules is sent to Sarvam when AI is allowed in your
          workspace. For deeper tasks a paid workspace can use Chorus, which runs on models from
          Anthropic (Claude), either directly or through Amazon Web Services (Amazon Bedrock). Both
          process the text only to return suggestions to you.
        </li>
      </ul>
      <p>They process data only to provide their service to us.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your research for as long as your workspace exists. When you delete an item, a
        project or your account, it is removed from the service; backups that contain it expire on
        our providers&apos; normal backup schedule. Plugin tokens expire on their own and can be
        revoked at any time.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>See, change, export or delete your research from inside {APP_NAME}.</li>
        <li>Disconnect the FigJam plugin or revoke tokens in Settings → Integrations.</li>
        <li>Ask us for a copy of your account data, or to delete your account.</li>
      </ul>

      <p>
        See also our <a href={ROUTES.terms}>terms of service</a>.
      </p>

      <h2>Contact</h2>
      <p>
        {SUPPORT_EMAIL ? (
          <>
            Questions about privacy? Write to{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </>
        ) : (
          <>
            Questions about privacy? Sign in to{' '}
            <a href={new URL(ROUTES.login, APP_URL).href}>{APP_NAME}</a> and contact us from there.
          </>
        )}{' '}
        If we change this policy in a way that matters, we will say so in the app before it takes
        effect.
      </p>
    </PublicPage>
  );
}
