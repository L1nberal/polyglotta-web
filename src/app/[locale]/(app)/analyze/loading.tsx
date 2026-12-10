import { Pulse } from "@/features/shell/LoadingPulse";

/**
 * The analyze screen's placeholder, in the shape of the page that replaces it:
 * heading, the two input-mode tabs and one card with the passage field, its
 * counter and the Scan button. It overrides the group's generic placeholder.
 * Decorative only.
 */
export default function AnalyzeLoading() {
  return (
    <div aria-hidden="true" data-app-loading="analyze" className="mx-auto max-w-3xl px-6 py-8">
      <div className="flex h-16 items-center">
        <Pulse className="h-8 w-56" />
      </div>
      <Pulse className="mt-8 h-8 w-64 rounded-xl" />
      <div data-loading-card="" className="mt-2 flex flex-col gap-4 rounded-xl border bg-card p-6">
        <Pulse className="h-4 w-40" />
        <Pulse className="h-64 w-full rounded-lg" />
        <div className="flex items-center justify-between gap-4">
          <Pulse className="h-4 w-28" />
          <Pulse className="h-9 w-24 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
