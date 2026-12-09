"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AUTO_START_DELAY_MS, shouldAutoStart } from "./tour-machine";
import { useTourReplay, type TourReplay } from "./TourProvider";

// The tour module is requested only when a tour actually starts (D-05): the
// learning app does not pay for it on every Analyze visit. A failed chunk renders
// nothing (D-25); the seen write lives inside FirstEntryTour, so nothing is marked seen.
const FirstEntryTour = dynamic(() => import("./FirstEntryTour").catch(() => ({ default: () => null })), {
  ssr: false,
});

/**
 * A first-run tour must not start twice in one page load: after a failed check, a
 * failed persist or a soft navigation back to Analyze the next start is the next
 * full first-visit load (UI-SPEC: "the next first-visit load").
 */
let firstRunShownThisLoad = false;

export function resetTourLoaderForTests(): void {
  firstRunShownThisLoad = false;
}

/** Typing in a field, or pressing a scan or submit button, means the learner has started. */
function isStartSignal(event: Event): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;

  if (event.type === "click") {
    return target.closest('[data-tour="scan"], button[type="submit"]') !== null;
  }

  return target.matches("textarea, input");
}

/**
 * Client loader beside the Analyze workspace. `autoStart` is the server's decision
 * from GET /api/me (only tourCompletedAt === null); this component never decides
 * it. It adds the start rules (D-17): wait AUTO_START_DELAY_MS, then require the
 * idle input on screen, nothing busy and nothing typed. A failed check is final
 * for this load. A replay from the header Help menu (D-19) bypasses all of that.
 */
export function TourLoader({ autoStart }: { autoStart: boolean }) {
  const [open, setOpen] = useState(false);
  const { replay: pendingReplay, clearReplay } = useTourReplay();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  // A replay entered through ?tour=1 (Show tour from another app page). Only the exact
  // value "1" counts; the value itself is never used to build a URL (T-06-26).
  const [queryReplay, setQueryReplay] = useState<TourReplay | null>(null);
  const hasTourFlag = searchParams.get("tour") === "1";
  const flagHandledRef = useRef(false);
  // Once a replay has been asked for, the first-run auto start must not stack a second tour.
  const replayStartedRef = useRef(false);

  const replay = queryReplay ?? pendingReplay;

  useEffect(() => {
    if (replay) replayStartedRef.current = true;
  }, [replay]);

  useEffect(() => {
    if (!hasTourFlag) {
      flagHandledRef.current = false;
      return;
    }
    if (flagHandledRef.current) return;
    flagHandledRef.current = true;
    replayStartedRef.current = true;

    // Take over a pending provider replay (it carries the Help trigger to focus) so only one tour opens.
    setQueryReplay(pendingReplay ?? { nonce: 0, returnFocusTo: null });
    clearReplay();
    router.replace(pathname, { scroll: false });
  }, [hasTourFlag, pendingReplay, clearReplay, router, pathname]);

  const closeReplay = useCallback(() => {
    setQueryReplay(null);
    clearReplay();
  }, [clearReplay]);

  useEffect(() => {
    if (!autoStart || firstRunShownThisLoad) return;

    let typed = false;
    const onSignal = (event: Event) => {
      if (isStartSignal(event)) typed = true;
    };
    const signals = ["input", "keydown", "click"] as const;
    for (const type of signals) document.addEventListener(type, onSignal, true);
    const stopListening = () => {
      for (const type of signals) document.removeEventListener(type, onSignal, true);
    };

    const timer = window.setTimeout(() => {
      firstRunShownThisLoad = true;
      stopListening();

      // The result view has no [data-tour="input"], so only the idle screen starts the tour.
      const hasInput = document.querySelector('[data-tour="input"]') !== null;
      // Persistent status lines (selection count, expired notice) are not loading: only aria-busy counts.
      const busy = document.querySelector('[aria-busy="true"]') !== null;

      if (replayStartedRef.current) return;
      if (shouldAutoStart({ tourCompletedAt: null, hasInput, busy, typed })) setOpen(true);
    }, AUTO_START_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
      stopListening();
    };
  }, [autoStart]);

  // A replay asked for from the Help menu (D-19): the learner asked, so the start
  // checks (idle, busy, typed) are skipped, and it never records anything.
  if (replay) {
    return (
      <FirstEntryTour
        key={replay.nonce}
        mode="replay"
        returnFocusTo={replay.returnFocusTo}
        onClose={closeReplay}
      />
    );
  }

  if (!open) return null;

  return <FirstEntryTour mode="first-run" onClose={() => setOpen(false)} />;
}
