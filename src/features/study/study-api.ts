import { API_URL } from "@/features/analysis/analysis-api";
import type {
  EmptyReason,
  ReviewBody,
  StudyCard,
  StudyCounts,
  StudySettings,
  StudySummary,
} from "./types";

/** A study write is one indexed transaction; a stuck request must not freeze the session. */
const REQUEST_TIMEOUT_MS = 15_000;

export type StudyFailure = { ok: false; code: string };

/** The queue state every next-card and review answer carries. */
export type StudyBatch = {
  card: StudyCard | null;
  counts: StudyCounts;
  emptyReason?: EmptyReason;
  summary?: StudySummary;
};

export type NextCardOutcome = ({ ok: true } & StudyBatch) | StudyFailure;

/** `applied: false` is a stale or duplicate submit and is still a success (D-21). */
export type ReviewOutcome = ({ ok: true; applied: boolean } & StudyBatch) | StudyFailure;

export type DueCountsOutcome = { ok: true; counts: Record<string, number> } | StudyFailure;

export type StudySettingsOutcome = { ok: true; settings: StudySettings } | StudyFailure;

type ResponseBody = {
  ok?: boolean;
  applied?: boolean;
  card?: StudyCard | null;
  counts?: StudyCounts | Record<string, number>;
  emptyReason?: EmptyReason;
  summary?: StudySummary;
  settings?: StudySettings;
  error?: string;
} | null;

type RequestResult = { response: Response; body: ResponseBody } | { code: string };

/**
 * Sends one request to /api with the session cookie. Never throws: every
 * failure is returned as a stable code for the caller to localize (the server
 * text is never shown). Content-Type is only sent with a body, so a GET stays
 * a simple request without a CORS preflight.
 */
async function request(
  path: string,
  method: "GET" | "POST" | "PUT",
  payload?: unknown,
): Promise<RequestResult> {
  try {
    const response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: "include",
      ...(payload === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as ResponseBody;

    return { response, body };
  } catch {
    return { code: "NETWORK_ERROR" };
  }
}

function failure(outcome: RequestResult): StudyFailure {
  if ("code" in outcome) {
    return { ok: false, code: outcome.code };
  }

  return { ok: false, code: outcome.body?.error ?? "INTERNAL_ERROR" };
}

function succeeded(
  outcome: RequestResult,
): outcome is { response: Response; body: NonNullable<ResponseBody> } {
  return !("code" in outcome) && outcome.response.ok && outcome.body?.ok === true;
}

function isCounts(value: unknown): value is StudyCounts {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const counts = value as Record<string, unknown>;

  return (
    typeof counts.new === "number" &&
    typeof counts.learning === "number" &&
    typeof counts.review === "number"
  );
}

/** A card answer needs `counts`, and `card` must be a card or an explicit null. */
function toBatch(body: NonNullable<ResponseBody>): StudyBatch | null {
  if (!isCounts(body.counts) || body.card === undefined) {
    return null;
  }

  return {
    card: body.card,
    counts: body.counts,
    ...(body.emptyReason ? { emptyReason: body.emptyReason } : {}),
    ...(body.summary ? { summary: body.summary } : {}),
  };
}

/**
 * The learner's IANA time zone (D-14), or null when the browser cannot report
 * one. The server needs it to cut the learner's local day.
 */
export function browserTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    return zone ? zone : null;
  } catch {
    return null;
  }
}

function collectionPath(collectionId: string): string {
  return `/collections/${encodeURIComponent(collectionId)}/study`;
}

/** GET /api/collections/:id/study/next: the next card of the server-built queue. */
export async function fetchNextCard(
  collectionId: string,
  timeZone: string,
): Promise<NextCardOutcome> {
  const outcome = await request(
    `${collectionPath(collectionId)}/next?timeZone=${encodeURIComponent(timeZone)}`,
    "GET",
  );

  if (succeeded(outcome)) {
    const batch = toBatch(outcome.body);

    if (batch) {
      return { ok: true, ...batch };
    }
  }

  return failure(outcome);
}

/**
 * POST /api/collections/:id/study/reviews: saves one rating at once (D-21) and
 * returns the next card in the same answer.
 */
export async function postReview(
  collectionId: string,
  body: ReviewBody,
): Promise<ReviewOutcome> {
  const outcome = await request(`${collectionPath(collectionId)}/reviews`, "POST", body);

  if (succeeded(outcome) && typeof outcome.body.applied === "boolean") {
    const batch = toBatch(outcome.body);

    if (batch) {
      return { ok: true, applied: outcome.body.applied, ...batch };
    }
  }

  return failure(outcome);
}

/** GET /api/study/due-counts: advisory due counts for every collection of the learner. */
export async function fetchDueCounts(timeZone: string): Promise<DueCountsOutcome> {
  const outcome = await request(`/study/due-counts?timeZone=${encodeURIComponent(timeZone)}`, "GET");

  if (succeeded(outcome) && typeof outcome.body.counts === "object" && outcome.body.counts !== null) {
    return { ok: true, counts: outcome.body.counts as Record<string, number> };
  }

  return failure(outcome);
}

/** GET /api/collections/:id/study/settings */
export async function fetchStudySettings(collectionId: string): Promise<StudySettingsOutcome> {
  const outcome = await request(`${collectionPath(collectionId)}/settings`, "GET");

  if (succeeded(outcome) && outcome.body.settings) {
    return { ok: true, settings: outcome.body.settings };
  }

  return failure(outcome);
}

/** PUT /api/collections/:id/study/settings: replaces the three settings. */
export async function saveStudySettings(
  collectionId: string,
  settings: StudySettings,
): Promise<StudySettingsOutcome> {
  const outcome = await request(`${collectionPath(collectionId)}/settings`, "PUT", settings);

  if (succeeded(outcome) && outcome.body.settings) {
    return { ok: true, settings: outcome.body.settings };
  }

  return failure(outcome);
}
