"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

/** One-shot hand-off: the next page focuses its h1 when this key is set. */
export const FOCUS_TITLE_KEY = "polyglot:focus-title";

type StatusValue = {
  message: string;
  announce: (message: string) => void;
  clear: () => void;
};

const noop = () => {};

// Outside a provider (the detail page) announcing is a safe no-op.
const StatusContext = createContext<StatusValue>({ message: "", announce: noop, clear: noop });

/** Holds the latest success message shown by the always-mounted StatusLine. */
export function StatusProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const announce = useCallback((next: string) => setMessage(next), []);
  const clear = useCallback(() => setMessage(""), []);
  const value = useMemo(() => ({ message, announce, clear }), [message, announce, clear]);

  return <StatusContext.Provider value={value}>{children}</StatusContext.Provider>;
}

/** Announce a success message or clear the previous one when the next mutation starts. */
export function useStatus(): Pick<StatusValue, "announce" | "clear"> {
  const { announce, clear } = useContext(StatusContext);

  return { announce, clear };
}

/**
 * The status line is mounted even when empty so assistive technology announces
 * a message when it appears (role="status" live region).
 */
export function StatusLine() {
  const { message } = useContext(StatusContext);

  return (
    <p role="status" className="min-h-5 text-sm text-foreground">
      {message}
    </p>
  );
}

/**
 * Moves focus to the page h1 when the previous page asked for it through the
 * one-shot sessionStorage flag (a deleted collection's trigger no longer
 * exists after navigation). Clears the flag so a reload does not refocus.
 */
export function FocusTitleOnArrival() {
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(FOCUS_TITLE_KEY) === null) return;

      window.sessionStorage.removeItem(FOCUS_TITLE_KEY);
      document.getElementById("page-title")?.focus();
    } catch {
      // Storage can be unavailable (privacy modes); focus hand-off is best effort.
    }
  }, []);

  return null;
}
