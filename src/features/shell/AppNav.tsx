"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
 */
export function AppNav({ locale, labels }: { locale: string; labels: AppNavLabels }) {
  const pathname = usePathname();

  const links: { href: string; label: string; tour?: string }[] = [
    { href: `/${locale}/analyze`, label: labels.analyze },
    // The first-entry tour spotlights this link in its last step (it has no behaviour here).
    { href: `/${locale}/collections`, label: labels.collections, tour: "collections" },
  ];

  return (
    <nav aria-label={labels.main} className="h-10 overflow-x-auto border-b bg-card px-4">
      <ul className="flex h-full items-stretch gap-2">
        {links.map(({ href, label, tour }) => {
          const active = pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                data-tour={tour}
                className={cn(
                  "flex items-center whitespace-nowrap rounded-t-lg border-b-2 border-transparent px-2 text-sm font-semibold hover:bg-accent hover:text-foreground",
                  active ? "border-primary text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
