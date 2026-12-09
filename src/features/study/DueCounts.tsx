"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { browserTimeZone, fetchDueCounts } from "./study-api";

type DueStatus = "loading" | "ready" | "error";

type DueState = { status: DueStatus; counts: Record<string, number> };

type DueCountsValue = DueState & {
  /** Refetches the counts; the previous numbers stay on screen until the answer arrives. */
  refresh: () => void;
};

const noop = () => {};

// Outside a provider the counts are simply absent: a safe no-op, like StatusContext.
const DueCountsContext = createContext<DueCountsValue>({
  status: "error",
  counts: {},
  refresh: noop,
});

/**
 * Holds the due counts of every collection of the learner. The grid and detail
 * pages are Server Components that cannot know the browser time zone, so the
 * counts are fetched here, once per mount, with the browser's IANA zone (D-14).
 * The count is advisory: a failure leaves the due line out and Study still works.
 */
export function DueCountsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DueState>({ status: "loading", counts: {} });
  const started = useRef(false);

  const load = useCallback(async () => {
    const zone = browserTimeZone();

    if (!zone) {
      setState((previous) => (previous.status === "ready" ? previous : { status: "error", counts: {} }));
      return;
    }

    const outcome = await fetchDueCounts(zone);

    setState((previous) => {
      if (outcome.ok) {
        return { status: "ready", counts: outcome.counts };
      }

      // A failed refresh keeps the numbers already shown.
      return previous.status === "ready" ? previous : { status: "error", counts: {} };
    });
  }, []);

  useEffect(() => {
    // Strict mode runs effects twice in development; one request is enough.
    if (started.current) return;

    started.current = true;
    void load();
  }, [load]);

  const refresh = useCallback(() => {
    void load();
  }, [load]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);

  return <DueCountsContext.Provider value={value}>{children}</DueCountsContext.Provider>;
}

/** The shared counts, or an error state with a no-op refresh outside a provider. */
export function useDueCounts(): DueCountsValue {
  return useContext(DueCountsContext);
}

/**
 * One collection's due line. `min-h-5` is always reserved so a tile does not
 * jump between the skeleton, the count and the omitted state.
 */
export function DueCount({ collectionId }: { collectionId: string }) {
  const t = useTranslations("study");
  const { status, counts } = useDueCounts();
  const count = counts[collectionId];

  let content: ReactNode = null;

  if (status === "loading") {
    content = (
      <span
        aria-hidden="true"
        className="block h-5 w-24 animate-pulse rounded bg-muted motion-reduce:animate-none"
      />
    );
  } else if (status === "ready" && typeof count === "number") {
    content = (
      <p
        className={
          count > 0 ? "text-sm font-semibold text-foreground" : "text-sm text-muted-foreground"
        }
      >
        {t("dueCount", { count })}
      </p>
    );
  }

  return <div className="min-h-5">{content}</div>;
}
