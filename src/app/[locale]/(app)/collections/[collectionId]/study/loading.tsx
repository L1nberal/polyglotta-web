import { Pulse } from "@/features/shell/LoadingPulse";

/**
 * The study screen's placeholder, in the shape of the session: back link, the
 * collection name and one flashcard. Without it, opening a study session would
 * show the collection page's card list. Decorative only.
 */
export default function StudyLoading() {
  return (
    <div aria-hidden="true" data-app-loading="study" className="mx-auto max-w-xl px-6 py-8 pb-16">
      <Pulse className="h-5 w-24" />
      <Pulse className="mt-8 h-5 w-40" />
      <Pulse className="mt-2 h-4 w-28" />
      <div data-loading-card="" className="mt-6 flex flex-col gap-4 rounded-xl border bg-card p-4">
        <Pulse className="h-6 w-2/3" />
        <Pulse className="h-4 w-1/2" />
        <Pulse className="h-24 w-full" />
        <Pulse className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}
