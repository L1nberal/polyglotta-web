"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

export type AppNavLabels = {
  main: string;
  analyze: string;
  collections: string;
};

/**
 * Authenticated app navigation (SCAN-01, D-04): Analyze and Collections, shown
 * directly under AppHeader on every (app) page. The active link is read from
 * the current pathname and marked with aria-current and a 2px primary underline;
 * Collections stays active on every /collections/[id] page.
 *
 * Pages are server-rendered from API data, so a click can take a moment to land.
 * The clicked link shows as active at once and a thin bar runs under the nav
 * until the new pathname arrives (no loading.tsx: streaming would let the motion
 * layer touch page nodes before they hydrate). aria-current stays on the real page.
 */
export function AppNav({ locale, labels }: { locale: string; labels: AppNavLabels }) {
  const pathname = usePathname();
  const [pending, setPending] = useState<{ href: string; from: string | null } | null>(null);

  // Any pathname change (the click landing, back/forward) ends the pending state.
  if (pending && pending.from !== pathname) setPending(null);

  const isActive = (href: string) => pathname === href || pathname?.startsWith(`${href}/`) === true;

  function handleClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
    // New tabs, windows and downloads do not navigate this page.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (pathname === href) return;

    setPending({ href, from: pathname });
  }

  const links: { href: string; label: string; tour?: string }[] = [
    { href: `/${locale}/analyze`, label: labels.analyze },
    // The first-entry tour spotlights this link in its last step (it has no behaviour here).
    { href: `/${locale}/collections`, label: labels.collections, tour: "collections" },
  ];

  return (
    <nav
      aria-label={labels.main}
      aria-busy={pending ? true : undefined}
      className="relative h-10 overflow-x-auto border-b bg-card px-4"
    >
      <ul className="flex h-full items-stretch gap-2">
        {links.map(({ href, label, tour }) => {
          const current = isActive(href);
          const shown = pending ? pending.href === href : current;
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                data-tour={tour}
                onClick={(event) => handleClick(event, href)}
                className={cn(
                  "flex items-center whitespace-nowrap rounded-t-lg border-b-2 border-transparent px-2 text-sm font-semibold hover:bg-accent hover:text-foreground",
                  shown ? "border-primary text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      {pending ? (
        <span
          aria-hidden="true"
          data-nav-pending=""
          className="absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-primary/60 motion-reduce:animate-none"
        />
      ) : null}
    </nav>
  );
}
