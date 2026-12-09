/**
 * Which catalog namespaces reach the browser, per route group (PERF-L1, G-06-4).
 *
 * next-intl serializes whatever a NextIntlClientProvider receives into the page HTML, so each
 * group layout passes only what its client components read. The public group (landing, legal)
 * has no client component that calls useTranslations or useMessages: its texts are resolved on
 * the server and handed down as props, so nothing is sent.
 */

export type ClientMessageGroup = "public" | "app" | "auth";

/**
 * Catalog namespaces only server components read. They never reach a client provider, so the
 * legal text and the SEO copy stay out of every page's payload.
 */
export const SERVER_ONLY_NAMESPACES: readonly string[] = ["legal", "meta"];

/**
 * Namespaces the public group's client components read. Empty today; a client component under
 * features/landing or features/public that starts calling useTranslations must add its
 * namespace here (tests/client-messages.test.ts fails otherwise).
 */
export const PUBLIC_CLIENT_NAMESPACES: readonly string[] = [];

type Messages = Record<string, unknown>;

/** The catalog subset a route group's provider may serialize into its pages. */
export function clientMessagesFor(messages: Messages, group: ClientMessageGroup): Messages {
  const allowed = (namespace: string) =>
    group === "public"
      ? PUBLIC_CLIENT_NAMESPACES.includes(namespace)
      : !SERVER_ONLY_NAMESPACES.includes(namespace);

  return Object.fromEntries(Object.entries(messages).filter(([namespace]) => allowed(namespace)));
}

/**
 * The full catalog for a locale, read the way i18n/request.ts reads it. Group layouts use this
 * with clientMessagesFor instead of getMessages() so the (app) gate test, which mocks only the
 * framework edges of next-intl/server, keeps running the real layout.
 */
export async function loadMessages(locale: string): Promise<Messages> {
  return (await import(`../../messages/${locale}.json`)).default as Messages;
}
