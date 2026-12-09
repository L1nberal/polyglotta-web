import { API_URL } from "@/features/analysis/analysis-api";
import type { Card, CardBody, CollectionSummary, DuplicateCard } from "./types";

/** A collection write is one indexed statement; a stuck request must not lock a dialog. */
const REQUEST_TIMEOUT_MS = 15_000;

export type ApiFailure = { ok: false; code: string };

export type CreateCollectionOutcome =
  | { ok: true; collection: CollectionSummary }
  | ApiFailure;

export type RenameCollectionOutcome = CreateCollectionOutcome;

export type DeleteCollectionOutcome = { ok: true; deletedCards: number } | ApiFailure;

/** `existing` is only ever set for CARD_DUPLICATE: the newest matching card (D-10). */
export type CardFailure = { ok: false; code: string; existing?: DuplicateCard };

export type CreateCardOutcome = { ok: true; card: Card } | CardFailure;

export type UpdateCardOutcome = CreateCardOutcome;

export type DeleteCardOutcome = { ok: true } | ApiFailure;

type ResponseBody = {
  ok?: boolean;
  collection?: CollectionSummary;
  card?: Card;
  existing?: DuplicateCard;
  deletedCards?: number;
  error?: string;
} | null;

/**
 * Sends one write to /api/collections with the session cookie. Never throws:
 * every failure is returned as a stable code for the caller to localize (the
 * server text is never shown, T-03-19).
 */
async function request(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  payload?: unknown,
): Promise<{ response: Response; body: ResponseBody } | { code: string }> {
  try {
    const response = await fetch(`${API_URL}/api/collections${path}`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as ResponseBody;

    return { response, body };
  } catch {
    return { code: "NETWORK_ERROR" };
  }
}

function failure(outcome: { response: Response; body: ResponseBody } | { code: string }): ApiFailure {
  if ("code" in outcome) {
    return { ok: false, code: outcome.code };
  }

  return { ok: false, code: outcome.body?.error ?? "INTERNAL_ERROR" };
}

/** POST /api/collections: creates a named collection for the signed-in learner. */
export async function createCollection(name: string): Promise<CreateCollectionOutcome> {
  const outcome = await request("", "POST", { name });

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true && outcome.body.collection) {
    return { ok: true, collection: outcome.body.collection };
  }

  return failure(outcome);
}

/** PATCH /api/collections/:id: renames a collection (the default included, D-02). */
export async function renameCollection(
  id: string,
  name: string,
): Promise<RenameCollectionOutcome> {
  const outcome = await request(`/${encodeURIComponent(id)}`, "PATCH", { name });

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true && outcome.body.collection) {
    return { ok: true, collection: outcome.body.collection };
  }

  return failure(outcome);
}

/** DELETE /api/collections/:id: permanently deletes a non-default collection and its cards. */
export async function deleteCollection(id: string): Promise<DeleteCollectionOutcome> {
  const outcome = await request(`/${encodeURIComponent(id)}`, "DELETE");

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true) {
    return { ok: true, deletedCards: outcome.body.deletedCards ?? 0 };
  }

  return failure(outcome);
}

/** Maps a failed card write to its code; `existing` is passed through for CARD_DUPLICATE only. */
function cardFailure(
  outcome: { response: Response; body: ResponseBody } | { code: string },
): CardFailure {
  const base = failure(outcome);

  if (
    base.code === "CARD_DUPLICATE" &&
    !("code" in outcome) &&
    outcome.body?.existing &&
    typeof outcome.body.existing.id === "string"
  ) {
    return { ...base, existing: outcome.body.existing };
  }

  return base;
}

/**
 * POST /api/collections/:id/cards: adds one hand-typed card (D-09). A 409
 * CARD_DUPLICATE carries the newest matching card so the form can warn; the
 * resubmit with `allowDuplicate: true` creates it anyway (D-10).
 */
export async function createCard(collectionId: string, body: CardBody): Promise<CreateCardOutcome> {
  const outcome = await request(`/${encodeURIComponent(collectionId)}/cards`, "POST", body);

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true && outcome.body.card) {
    return { ok: true, card: outcome.body.card };
  }

  return cardFailure(outcome);
}

/**
 * PATCH /api/collections/:id/cards/:cardId: replaces every editable field (D-08).
 * Same failure shape as createCard: CARD_DUPLICATE carries the existing card,
 * CARD_NOT_FOUND means the card was removed elsewhere.
 */
export async function updateCard(
  collectionId: string,
  cardId: string,
  body: CardBody,
): Promise<UpdateCardOutcome> {
  const outcome = await request(
    `/${encodeURIComponent(collectionId)}/cards/${encodeURIComponent(cardId)}`,
    "PATCH",
    body,
  );

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true && outcome.body.card) {
    return { ok: true, card: outcome.body.card };
  }

  return cardFailure(outcome);
}

/** DELETE /api/collections/:id/cards/:cardId: permanently removes one card (D-11, D-03). */
export async function deleteCard(collectionId: string, cardId: string): Promise<DeleteCardOutcome> {
  const outcome = await request(
    `/${encodeURIComponent(collectionId)}/cards/${encodeURIComponent(cardId)}`,
    "DELETE",
  );

  if (!("code" in outcome) && outcome.response.ok && outcome.body?.ok === true) {
    return { ok: true };
  }

  return failure(outcome);
}
