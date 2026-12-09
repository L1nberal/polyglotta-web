import type { ReactNode } from "react";
import type { CollectionSummary } from "./types";

type CollectionGridProps = {
  collections: CollectionSummary[];
  /** `index` is the tile position, used for the decorative accent bar colour. */
  renderTile: (collection: CollectionSummary, index: number) => ReactNode;
};

/**
 * The tile grid (D-04): 1 column below sm, 2 at sm, 3 at lg, one `<li>` per
 * collection in API order (default first, then most recently updated).
 */
export function CollectionGrid({ collections, renderTile }: CollectionGridProps) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {collections.map((collection, index) => (
        <li key={collection.id} className="min-w-0">
          {renderTile(collection, index)}
        </li>
      ))}
    </ul>
  );
}
