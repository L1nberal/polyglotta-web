import { cookies } from "next/headers";
import { API_URL } from "@/lib/server-session";
import type { Card, CollectionRef, CollectionSummary } from "./types";

export type CollectionsResult =
  | { status: "ok"; collections: CollectionSummary[] }
  | { status: "error" };

export type CollectionCardsResult =
  | { status: "ok"; collection: CollectionRef; cards: Card[] }
  | { status: "notFound" }
  | { status: "error" };

/**
 * Server-only read of one collection's cards, newest first. The id comes from
 * the URL and is untrusted: it is URL-encoded into the path and the API alone
 * decides ownership, answering 404 for unknown, foreign or malformed ids
 * (T-03-14). Only the discriminated status reaches the page, never API text.
 */
export async function fetchCollectionCards(collectionId: string): Promise<CollectionCardsResult> {
  const cookieHeader = (await cookies()).toString();

  if (!cookieHeader) {
    return { status: "error" };
  }

  try {
    const response = await fetch(
      `${API_URL}/api/collections/${encodeURIComponent(collectionId)}/cards`,
      { headers: { cookie: cookieHeader }, cache: "no-store" },
    );

    if (response.status === 404) {
      return { status: "notFound" };
    }

    if (!response.ok) {
      return { status: "error" };
    }

    const body = (await response.json()) as {
      ok?: boolean;
      collection?: CollectionRef;
      cards?: Card[];
    };

    if (body.ok !== true || !body.collection || !Array.isArray(body.cards)) {
      return { status: "error" };
    }

    return { status: "ok", collection: body.collection, cards: body.cards };
  } catch {
    return { status: "error" };
  }
}

/**
 * Server-only read of every collection the learner owns (D-04). The incoming
 * cookie is forwarded to the API, which scopes the list by the session user
 * and lazily creates the default collection. Any failure is a bare "error" so
 * no API text can reach the page.
 */
export async function fetchCollections(): Promise<CollectionsResult> {
  const cookieHeader = (await cookies()).toString();

  if (!cookieHeader) {
    return { status: "error" };
  }

  try {
    const response = await fetch(`${API_URL}/api/collections`, {
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });

    if (!response.ok) {
      return { status: "error" };
    }

    const body = (await response.json()) as { ok?: boolean; collections?: CollectionSummary[] };

    if (body.ok !== true || !Array.isArray(body.collections)) {
      return { status: "error" };
    }

    return { status: "ok", collections: body.collections };
  } catch {
    return { status: "error" };
  }
}
