import type { ReactNode } from "react";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/marketing-shell";

const LINK = "text-[var(--m-fg)] underline-offset-4 hover:underline";

/** Shared frame for the privacy policy and terms. */
export function LegalPage({
  active,
  title,
  updated,
  intro,
  children,
}: {
  active: "privacy" | "terms";
  title: string;
  updated: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <MarketingShell active={active}>
      <article className="mx-auto max-w-2xl">
        <p className="text-sm font-bold text-[var(--m-accent)]">Legal</p>
        <h1 className="m-section-title mt-2 text-2xl sm:text-3xl">{title}</h1>
        <p className="mt-3 text-sm text-[var(--m-muted)]">
          Last updated {updated}. {intro}
        </p>
        <div className="m-legal-prose mt-10 space-y-8 text-[var(--m-muted)] leading-relaxed">
          {children}
        </div>
      </article>
    </MarketingShell>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight text-[var(--m-fg)]">
        {title}
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

/** Bullets with an optional bold lead-in. */
export function LegalList({ items }: { items: [string | null, ReactNode][] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map(([label, text], i) => (
        <li key={i}>
          {label ? (
            <span className="font-medium text-[var(--m-fg)]">{label}: </span>
          ) : null}
          {text}
        </li>
      ))}
    </ul>
  );
}

export function LegalLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={LINK}>
      {children}
    </Link>
  );
}

export function LegalEmail() {
  return (
    <a href="mailto:hello@logiparty.com" className={LINK}>
      hello@logiparty.com
    </a>
  );
}
