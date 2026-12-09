import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

/**
 * Retired Phase 1 placeholder home. The gate and onboarding still send
 * onboarded users here; they land on the analysis screen. The target is the
 * route's locale segment (already restricted by [locale]/layout) plus a fixed
 * path, never a query or header value.
 */
export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  redirect(`/${locale}/analyze`);
}
