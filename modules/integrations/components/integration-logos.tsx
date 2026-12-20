/**
 * Small marks for the Integrations screen, drawn as simple SVGs so they stay
 * crisp and work on light and dark themes. Decorative: the tile names the app.
 */

type LogoProps = { className?: string };

export function FigJamLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 38 57" className={className} aria-hidden="true">
      <path fill="#1ABCFE" d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" />
      <path fill="#0ACF83" d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" />
      <path fill="#FF7262" d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" />
      <path fill="#F24E1E" d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" />
      <path fill="#A259FF" d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" />
    </svg>
  );
}

export function GoogleMeetLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      <path fill="#00832D" d="m27 20 5 5.7 6.7 4.3 1.2-10-1.2-9.8-6.8 3.8L27 20Z" />
      <path
        fill="#0066DA"
        d="M2 29.1v8.4C2 39.4 3.6 41 5.5 41h8.4l1.7-6.3-1.7-5.6-5.8-1.7L2 29.1Z"
        transform="translate(0 -1)"
      />
      <path fill="#E94235" d="M13.9 0 2 11.9l6.1 1.7 5.8-1.7 1.7-5.4L13.9 0Z" />
      <path fill="#2684FC" d="M13.9 11.9H2v16.2h11.9V11.9Z" />
      <path
        fill="#00AC47"
        d="m45.9 4.6-7.2 6v19.4l7.2 5.9c1.1.9 2.7.1 2.7-1.3V5.9c0-1.4-1.6-2.2-2.7-1.3ZM27 20v8.1H13.9V40h19.3c1.9 0 3.5-1.6 3.5-3.5v-7.4L27 20Z"
      />
      <path fill="#FFBA00" d="M33.2 0H13.9v11.9H27V20l9.7-8V3.5C36.7 1.6 35.1 0 33.2 0Z" />
    </svg>
  );
}

export function ZoomLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#0B5CFF" />
      <rect x="9" y="16" width="20" height="16" rx="4" fill="#fff" />
      <path fill="#fff" d="m31 21.5 6.6-4.3c.6-.4 1.4 0 1.4.8v12c0 .8-.8 1.2-1.4.8L31 26.5v-5Z" />
    </svg>
  );
}

export function MicrosoftTeamsLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 48 44" className={className} aria-hidden="true">
      <circle cx="40" cy="8" r="5" fill="#5059C9" />
      <path
        fill="#5059C9"
        d="M34 16h12a2 2 0 0 1 2 2v11a8 8 0 0 1-8 8 8 8 0 0 1-8-8V18a2 2 0 0 1 2-2Z"
      />
      <circle cx="25" cy="7" r="7" fill="#7B83EB" />
      <path fill="#7B83EB" d="M14 16h22a2 2 0 0 1 2 2v13a12 12 0 0 1-24 0V18a2 2 0 0 1 2-2Z" />
      <rect x="0" y="11" width="24" height="24" rx="3" fill="#4B53BC" />
      <path fill="#fff" d="M17.5 17.5h-11v2.6h4.1V31h2.8V20.1h4.1v-2.6Z" />
    </svg>
  );
}

export function MiroLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#FFD02F" />
      <path
        fill="#050038"
        d="M31.6 12h-5.1l4.3 7.5L21.4 12h-5.1l4.3 9.3L11.6 12H6.5l5.1 11.7L6.5 36h5.1l11.1-17.9L18.4 36h5.1l11.1-19.4L30.3 36h5.1L41.5 12h-5.1l-4.6 10.1z"
      />
    </svg>
  );
}

export function LinearLogo({ className }: LogoProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#5E6AD2" />
      <path
        fill="#fff"
        d="M10.3 28.4a15 15 0 0 0 9.3 9.3zm-.7-4.2 14.2 14.2c1.4-.2 2.7-.6 3.9-1.2L10.8 20.3a14.6 14.6 0 0 0-1.2 3.9zm2.2-7.2 19.2 19.2c1-.7 1.9-1.5 2.7-2.4L14.2 14.3c-.9.8-1.7 1.7-2.4 2.7zm4.4-5.3 17 17c.9-.8 1.7-1.7 2.4-2.7L19.7 8.6a15 15 0 0 0-3.5 3.1zm6.9-2.6 11.4 11.4A15 15 0 0 0 24.1 9.1z"
      />
    </svg>
  );
}
