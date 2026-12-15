import Image from 'next/image';
import type { ReactNode } from 'react';
import { APP_URL, LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { Spotlight } from './Spotlight';
import { Glow } from './MarketingShell';

const signUp = () => new URL(ROUTES.signup, APP_URL).href;
const landing = (path: string) => new URL(path, LANDING_URL).href;

export function PageHero({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow?: string;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden">
      <Glow className="top-0 h-[460px] w-[1100px]" />
      <div className="relative mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pb-12 pt-20">
        {eyebrow ? (
          <p className="font-mono text-xs uppercase tracking-wide text-accent-text">{eyebrow}</p>
        ) : null}
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
          {title}
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-fg-secondary">{text}</p>
        {children}
      </div>
    </section>
  );
}

export function HeroActions({ secondary }: { secondary?: { label: string; path: string } }) {
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <a href={signUp()} className={buttonVariants({ size: 'lg' })}>
        Start free
      </a>
      {secondary ? (
        <a
          href={landing(secondary.path)}
          className={buttonVariants({ variant: 'secondary', size: 'lg' })}
        >
          {secondary.label}
        </a>
      ) : null}
    </div>
  );
}

export function Split({
  eyebrow,
  title,
  text,
  points,
  img,
  alt,
  flip,
}: {
  eyebrow?: string;
  title: string;
  text: string;
  points?: readonly string[];
  img?: string;
  alt?: string;
  flip?: boolean;
}) {
  return (
    <section className={img ? 'grid items-center gap-10 md:grid-cols-2' : 'max-w-2xl'}>
      <div className={flip ? 'md:order-2' : undefined}>
        {eyebrow ? <p className="font-mono text-xs text-accent-text">{eyebrow}</p> : null}
        <h2 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.03em]">{title}</h2>
        <p className="mt-4 text-[15px] leading-7 text-fg-secondary">{text}</p>
        {points ? (
          <ul className="mt-5 space-y-2 text-sm text-fg-secondary">
            {points.map((p) => (
              <li key={p} className="flex gap-2">
                <span aria-hidden="true" className="text-accent-text">
                  →
                </span>
                {p}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {img ? (
        <div className="overflow-hidden rounded-card border border-border">
          <Image
            src={img}
            alt={alt ?? ''}
            width={1800}
            height={1125}
            sizes="(min-width: 768px) 560px, 100vw"
            className="w-full"
          />
        </div>
      ) : null}
    </section>
  );
}

export function CardGrid({
  items,
  cols = 3,
}: {
  items: ReadonlyArray<{ title: string; text: string; tag?: string }>;
  cols?: 2 | 3;
}) {
  return (
    <div
      data-stagger
      className={cols === 3 ? 'grid gap-5 md:grid-cols-3' : 'grid gap-5 md:grid-cols-2'}
    >
      {items.map((i) => (
        <Spotlight key={i.title} className="rounded-card border border-border bg-surface p-6">
          <h3 className="flex items-center gap-2 text-base font-medium">
            {i.title}
            {i.tag ? (
              <span className="rounded-pill border border-accent-border px-2 py-0.5 text-[11px] font-medium text-accent-text">
                {i.tag}
              </span>
            ) : null}
          </h3>
          <p className="mt-2 text-sm leading-6 text-fg-secondary">{i.text}</p>
        </Spotlight>
      ))}
    </div>
  );
}

export function ClosingBand({ title, text }: { title: string; text: string }) {
  return (
    <section className="relative mt-28 overflow-hidden border-t border-border/60 px-6 py-24 text-center">
      <Glow className="top-0 h-[360px] w-[900px]" />
      <h2 className="relative text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-4xl">
        {title}
      </h2>
      <p className="relative mt-3 text-fg-secondary">{text}</p>
      <div className="relative mt-7 flex justify-center gap-3">
        <a href={signUp()} className={buttonVariants({ size: 'lg' })}>
          Start free
        </a>
        <a
          href={landing(ROUTES.pricing)}
          className={buttonVariants({ variant: 'secondary', size: 'lg' })}
        >
          See pricing
        </a>
      </div>
    </section>
  );
}
