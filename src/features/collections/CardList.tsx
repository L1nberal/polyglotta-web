import type { ReactNode } from "react";
import type { Card } from "./types";

type CardListProps = {
  cards: Card[];
  /** Accessible name of the list: collections.cards.listLabel with the collection. */
  label: string;
  /** Builds one row; `actions` is the result of `renderActions(card)` for the row's actions slot. */
  renderCard: (card: Card, actions: ReactNode) => ReactNode;
  /** The Edit / Delete controls of a row (plan 03-06); omitted, rows have no actions. */
  renderActions?: (card: Card) => ReactNode;
};

/**
 * Cards in API order (newest first). Each `<li>` is a focus target
 * (tabIndex -1, id card-{id}) so the duplicate warning and delete flows of
 * plan 03-06 can move focus to a row. The `actions` handed to renderCard come
 * from `renderActions`, so the page stays the only place that knows the
 * client controls.
 */
export function CardList({ cards, label, renderCard, renderActions }: CardListProps) {
  return (
    <ul aria-label={label} className="flex flex-col gap-4">
      {cards.map((card) => (
        <li
          key={card.id}
          id={`card-${card.id}`}
          tabIndex={-1}
          className="scroll-mt-6 rounded-xl outline-none focus:ring-2 focus:ring-ring"
        >
          {renderCard(card, renderActions?.(card) ?? null)}
        </li>
      ))}
    </ul>
  );
}
