import { redirect } from "next/navigation";

/**
 * The Phase 2 My words page is retired (D-04): old bookmarks and links land on
 * the Collections grid. The target is a fixed path under the locale segment,
 * never a user-supplied URL.
 */
export default async function SavedPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/collections`);
}
