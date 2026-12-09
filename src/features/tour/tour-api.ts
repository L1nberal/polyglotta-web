import { API_URL } from "@/features/analysis/analysis-api";

/** The write is one indexed statement; a stuck request must not outlive the page for long. */
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Tells the account the first-run tour was seen (D-18). Never throws and shows
 * nothing: a failure only means the tour starts again on the next first-visit load.
 * keepalive lets the request finish when Skip is pressed just before a navigation.
 */
export async function markTourSeen(): Promise<"ok" | "failed"> {
  try {
    const response = await fetch(`${API_URL}/api/tour/complete`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      keepalive: true,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    return response.ok ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
