/**
 * Shown the moment a learning page is opened, while its server render waits on
 * the API (session, collections, cards). Header and nav stay; only the page area
 * shows this placeholder, so a tab switch answers at once instead of after the
 * round trips. Next also prefetches this boundary for visible links. Decorative
 * only: the page's own heading is announced when it lands.
 *
 * The page streams in behind it on a full load; the motion layer only moves nodes
 * React has hydrated (observe-scenes isReady), so streaming never causes a
 * hydration mismatch.
 */
export default function AppLoading() {
  return (
    <div aria-hidden="true" data-app-loading="" className="mx-auto max-w-5xl px-6 py-8">
      <div className="h-8 w-48 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-36 animate-pulse rounded-xl border bg-card motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}
