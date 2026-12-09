import type { Level, Pos } from "@/features/analysis/types";

/** One card of GET /api/collections/:id/cards (plan 03-01). Null POS/level mean "not specified" (D-09). */
export type Card = {
  id: string;
  word: string;
  lemma: string;
  pos: Pos | null;
  cefr: Level | null;
  meaning: string | null;
  phonetic: string | null;
  example: string | null;
  /** Always null in this phase (D-01); no image UI exists. */
  imageUrl: null;
  createdAt: string;
};

/**
 * The body of POST/PATCH /api/collections/:id/cards (plan 03-02). The API
 * treats PATCH as a full replace, so edits always send all six fields.
 * `allowDuplicate` is only present after the duplicate warning was shown (D-10).
 */
export type CardBody = {
  word: string;
  meaning: string;
  phonetic: string | null;
  example: string | null;
  pos: Pos | null;
  cefr: Level | null;
  allowDuplicate?: true;
};

/** The newest matching card the API reports with CARD_DUPLICATE (D-10). */
export type DuplicateCard = { id: string; word: string; meaning: string | null };

/** The collection a card list belongs to. `name` is null for the default collection. */
export type CollectionRef = { id: string; name: string | null; isDefault: boolean };

/** One tile of GET /api/collections (plan 03-01). `name` is null for the default collection. */
export type CollectionSummary = {
  id: string;
  name: string | null;
  isDefault: boolean;
  cardCount: number;
  createdAt: string;
  updatedAt: string;
};
