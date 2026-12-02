import type { Metadata } from 'next';
import { APP_NAME, APP_URL, SUPPORT_EMAIL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { PublicPage } from '../PublicPage';

export const metadata: Metadata = {
  title: 'Terms of service',
  description: `The terms for using ${APP_NAME}.`,
};

/**
 * Plain-language terms of service, served publicly on the landing host at /terms.
 * Google and Microsoft sign-in setup link to it. Have it reviewed before a paid launch.
 */
export default function TermsPage() {
  return (
    <PublicPage title="Terms of service" updated="Last updated 2 December 2026">
      <p>
        These terms cover your use of {APP_NAME}: the web app, its API and the {APP_NAME} plugin for
        FigJam. By creating an account or signing in, including with Google or Microsoft, you agree
        to them. If you use {APP_NAME} for a company, you agree on its behalf and confirm you are
        allowed to.
      </p>

      <h2>{APP_NAME} is in early access</h2>
      <p>
        {APP_NAME} is still being built. Features may change, appear or go away, and the service may
        sometimes be unavailable. We work to keep your data safe, but please keep your own copies of
        research you can&apos;t afford to lose. You can export it from inside {APP_NAME} at any
        time.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give a real email address and keep your sign-in details to yourself.</li>
        <li>You are responsible for what happens in your account and in workspaces you own.</li>
        <li>Tell us straight away if you think someone else has used your account.</li>
      </ul>

      <h2>Your research stays yours</h2>
      <p>
        You own the research you add: transcripts, notes, quotes, recordings and everything you make
        from them. You give us permission to store, process and show it only so we can run{' '}
        {APP_NAME} for you and your team, for example to search it, find themes, run the AI features
        you ask for, export it and sync it with FigJam. We don&apos;t sell it and don&apos;t use it
        to train AI models. Our <a href={ROUTES.privacy}>privacy policy</a> explains how we handle
        it.
      </p>

      <h2>Your participants</h2>
      <p>
        You are responsible for having the right to use the research you upload, including your
        participants&apos; informed consent and anything your company, client or ethics board
        requires. Record consent in {APP_NAME} and mark sensitive sources, so that quotes from
        people who withdrew consent are kept out of AI features, exports and share links.
      </p>

      <h2>Fair use</h2>
      <p>Please don&apos;t:</p>
      <ul>
        <li>upload anything illegal, or anything you don&apos;t have the right to share;</li>
        <li>try to get into other people&apos;s workspaces or data;</li>
        <li>
          overload, probe or break the service, or get around its limits, including the API and
          plugin rate limits;
        </li>
        <li>resell {APP_NAME} or copy it to build a competing product.</li>
      </ul>
      <p>We may pause or close accounts that do, and will tell you why where we can.</p>

      <h2>AI features</h2>
      <p>
        AI suggestions, themes and summaries can be wrong. Every suggestion links back to its
        evidence: check it before you rely on it or share it. You stay responsible for the decisions
        you make from your research.
      </p>

      <h2>Plans and limits</h2>
      <p>
        The free plan has limits, such as transcription minutes each month, which we show in the
        app. If we introduce paid plans, we will show the price and what it includes before you pay,
        and these terms will be updated first.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using {APP_NAME} and delete your projects or account at any time. If we ever
        shut {APP_NAME} down, we will give you notice in the app and time to export your research.
      </p>

      <h2>Liability</h2>
      <p>
        {APP_NAME} is provided &ldquo;as is&rdquo;. As far as the law allows, we are not liable for
        indirect losses, such as lost profits or lost data, and our total liability is limited to
        what you paid us in the 12 months before the claim (or nothing, on the free plan). Nothing
        here limits rights you have by law that can&apos;t be limited.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change these terms in a way that matters, we will say so in the app before the change
        takes effect. These terms are governed by the laws of India.{' '}
        {SUPPORT_EMAIL ? (
          <>
            Questions? Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
          </>
        ) : (
          <>
            Questions? Sign in to <a href={new URL(ROUTES.login, APP_URL).href}>{APP_NAME}</a> and
            contact us from there.
          </>
        )}
      </p>
    </PublicPage>
  );
}
