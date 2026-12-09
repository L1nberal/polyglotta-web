"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { usePathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

/**
 * next-intl strips the locale prefix, so /en, /vi and /zh all arrive here as "/".
 */
const LANDING_PATHNAME = "/";

/**
 * Log in and Create account for the public header. The landing hero already
 * carries both calls to action, so the header omits them on the landing route
 * only (quick 261207-gju) and keeps them on the other public pages (privacy,
 * terms). It is a client island so PublicHeader and the layout stay Server
 * Components; the server HTML is already correct for each route. Labels come
 * in as props (no message hooks here), so the public provider still ships no
 * namespaces (PERF-L1).
 */
export function HeaderAuthLinks({
  locale,
  loginLabel,
  signupLabel,
}: {
  locale: Locale;
  loginLabel: string;
  signupLabel: string;
}) {
  const pathname = usePathname();
  if (pathname === LANDING_PATHNAME) return null;

  return (
    <>
      <Button asChild variant="ghost" className="px-2 sm:px-4">
        <Link href={`/${locale}/sign-in`}>{loginLabel}</Link>
      </Button>
      <Button asChild variant="outline" className="hidden sm:inline-flex px-2 sm:px-4">
        <Link href={`/${locale}/signup`}>{signupLabel}</Link>
      </Button>
    </>
  );
}
