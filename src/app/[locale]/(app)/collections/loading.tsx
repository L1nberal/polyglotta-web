import { Pulse } from "@/features/shell/LoadingPulse";

/**
 * The collections screen's placeholder, in the shape of the page: heading with
 * the Import and New collection buttons, then the tile grid (accent bar, name,
 * card count, updated date, study button row). Decorative only.
 */
export default function CollectionsLoading() {
  return (
    <div aria-hidden="true" data-app-loading="collections" className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Pulse className="h-8 w-40" />
        <div className="flex items-center gap-2 max-sm:w-full max-sm:flex-col-reverse">
          <Pulse className="h-9 w-24 rounded-lg max-md:h-11 max-sm:w-full" />
          <Pulse className="h-9 w-36 rounded-lg max-md:h-11 max-sm:w-full" />
        </div>
      </div>
      <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <li
            key={index}
            data-loading-tile=""
            className="relative flex flex-col gap-2 overflow-hidden rounded-xl border bg-card px-6 pb-6 pt-8"
          >
            <div className="absolute inset-x-0 top-0 h-2 bg-muted" />
            <Pulse className="h-5 w-2/3" />
            <Pulse className="h-4 w-20" />
            <Pulse className="h-4 w-32" />
            <div className="mt-4 flex items-center justify-between">
              <Pulse className="h-8 w-20 rounded-lg" />
              <Pulse className="size-8 rounded-lg" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
