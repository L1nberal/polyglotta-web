import { Pulse } from "@/features/shell/LoadingPulse";

/**
 * One collection's placeholder, in the shape of the page: back link, name, card
 * count, the action row, then the list of word cards. It also keeps the list
 * screen's tile grid from showing while a collection opens. Decorative only.
 */
export default function CollectionLoading() {
  return (
    <div aria-hidden="true" data-app-loading="collection" className="mx-auto max-w-3xl px-6 py-8 pb-16">
      <Pulse className="h-5 w-24" />
      <div className="mt-8 flex flex-col gap-2">
        <Pulse className="h-8 w-56" />
        <Pulse className="h-4 w-24" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Pulse className="h-9 w-28 rounded-lg" />
          <Pulse className="h-9 w-24 rounded-lg" />
          <Pulse className="size-9 rounded-lg" />
          <Pulse className="size-9 rounded-lg" />
        </div>
      </div>
      <ul className="mt-6 flex flex-col gap-4">
        {[0, 1, 2].map((index) => (
          <li key={index} data-loading-card="" className="flex flex-col gap-2 rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-2">
              <Pulse className="h-5 w-32" />
              <Pulse className="h-4 w-16" />
              <Pulse className="ml-auto h-5 w-10 rounded-full" />
            </div>
            <Pulse className="h-4 w-3/4" />
            <Pulse className="h-4 w-1/2" />
          </li>
        ))}
      </ul>
    </div>
  );
}
