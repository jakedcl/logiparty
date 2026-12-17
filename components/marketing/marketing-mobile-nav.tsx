"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MarketingDemoLink } from "@/components/marketing/marketing-demo-link";

type NavItem =
  | { kind: "link"; href: string; label: string }
  | { kind: "demo"; label: string };

const LINKS: NavItem[] = [
  { kind: "link", href: "/#about", label: "Who it's for" },
  { kind: "link", href: "/#features", label: "Features" },
  { kind: "link", href: "/#how", label: "How it works" },
  { kind: "demo", label: "Demo" },
  { kind: "link", href: "/pricing", label: "Pricing" },
];

export function MarketingMobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <div className="m-mobile-nav lg:hidden">
      <button
        type="button"
        className="m-mobile-nav-toggle"
        aria-expanded={open}
        aria-controls="marketing-mobile-menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open ? (
        <>
          <button
            type="button"
            className="m-mobile-nav-backdrop"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <nav
            id="marketing-mobile-menu"
            className="m-mobile-nav-panel"
            aria-label="Main"
          >
            <ul className="m-mobile-nav-links">
              {LINKS.map((item) => (
                <li key={item.label}>
                  {item.kind === "demo" ? (
                    <MarketingDemoLink
                      className="m-mobile-nav-link"
                      onClick={() => setOpen(false)}
                    >
                      {item.label}
                    </MarketingDemoLink>
                  ) : (
                    <Link
                      href={item.href}
                      className="m-mobile-nav-link"
                      onClick={() => setOpen(false)}
                    >
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
              <li>
                <Link
                  href="/login"
                  className="m-mobile-nav-link"
                  onClick={() => setOpen(false)}
                >
                  Log in
                </Link>
              </li>
            </ul>
            <div className="m-mobile-nav-ctas">
              <Button asChild variant="outline" className="w-full">
                <MarketingDemoLink onClick={() => setOpen(false)}>
                  Try live demo
                </MarketingDemoLink>
              </Button>
              <Button asChild className="w-full">
                <Link href="/#request-access" onClick={() => setOpen(false)}>
                  Request a pilot
                </Link>
              </Button>
            </div>
          </nav>
        </>
      ) : null}
    </div>
  );
}