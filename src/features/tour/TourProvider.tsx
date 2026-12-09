"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type TourReplay = {
  /** Changes on every request so a repeat "Show tour" is a new event. */
  nonce: number;
  /** The Help menu trigger; focus returns here when the replay closes (D-19). */
  returnFocusTo: HTMLElement | null;
};

type TourReplayContextValue = {
  replay: TourReplay | null;
  requestReplay: (returnFocusTo: HTMLElement | null) => void;
  clearReplay: () => void;
};

const NOOP_VALUE: TourReplayContextValue = {
  replay: null,
  requestReplay: () => {},
  clearReplay: () => {},
};

const TourReplayContext = createContext<TourReplayContextValue>(NOOP_VALUE);

/**
 * Connects the header Help menu and the Analyze page's TourLoader (D-19). It
 * encloses the header, the nav and the page in the (app) layout so both read the
 * same state. Uses no next/navigation hook: the (app) layout renders without a
 * router in tests.
 */
export function TourProvider({ children }: { children: ReactNode }) {
  const [replay, setReplay] = useState<TourReplay | null>(null);

  const requestReplay = useCallback((returnFocusTo: HTMLElement | null) => {
    setReplay((current) => ({ nonce: (current?.nonce ?? 0) + 1, returnFocusTo }));
  }, []);

  const clearReplay = useCallback(() => setReplay(null), []);

  const value = useMemo(
    () => ({ replay, requestReplay, clearReplay }),
    [replay, requestReplay, clearReplay],
  );

  return <TourReplayContext.Provider value={value}>{children}</TourReplayContext.Provider>;
}

/** Outside a provider this is a no-op value (a replay request silently does nothing). */
export function useTourReplay(): TourReplayContextValue {
  return useContext(TourReplayContext);
}
