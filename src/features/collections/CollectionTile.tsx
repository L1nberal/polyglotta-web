import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { CollectionSummary } from "./types";

/** Decorative accent bar colours, cycled by tile position (D-21); never the only carrier of meaning. */
const ACCENT_BARS = ["bg-coral", "bg-teal", "bg-sun", "bg-violet"] as const;

type CollectionTileProps = {
  collection: CollectionSummary;
  /** Position in the grid; picks the decorative accent bar colour (coral, teal, sun, violet). */
  index?: number;
  /** Localized name: the stored name, or collections.defaultName while it is null. */
  displayName: string;
  cardCountLabel: string;
  updatedLabel: string;
  defaultBadgeLabel: string;
  href: string;
  /** Right-aligned controls row (Rename / Delete), filled by plan 03-04. */
  actions?: ReactNode;
  /** Study link-button, first in the actions row (plan 04-06). A slot keeps the tile server-rendered. */
  studyAction?: ReactNode;
  /** Due line under the card count (client island). A slot keeps the tile server-rendered. */
  dueSlot?: ReactNode;
};

/**
 * One collection tile (D-04). The name link is stretched over the whole tile;
 * the optional actions row sits above it (z-10) so no button is ever nested in
 * the link. Names are React text only and always wrap. The Study link and the
 * due line arrive through slot props so the tile stays a Server Component with
 * no hook or client directive. Tiles in a grid row share one height: the Card
 * is h-full inside the stretched list item, CardContent is flex-1 and the
 * actions row is mt-auto, so every row of actions ends at the card bottom.
 * Study sits left and Rename/Delete right on one row; the group wraps to a
 * right-aligned second line only on narrow tiles (quick 261207-gju).
 */
export function CollectionTile({
  collection,
  index = 0,
  displayName,
  cardCountLabel,
  updatedLabel,
  defaultBadgeLabel,
  href,
  actions,
  studyAction,
  dueSlot,
}: CollectionTileProps) {
  return (
    <Card
      data-motion="tile"
      className="relative h-full gap-2 pt-6 transition-[translate,rotate,scale] duration-200 ease-(--ease-pop) hover:ring-foreground/40 motion-safe:hover:-translate-y-1 hover:shadow-(--shadow-lift) has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/80"
    >
      <span
        aria-hidden="true"
        data-accent-bar=""
        className={`pointer-events-none absolute inset-x-0 top-0 h-2 ${ACCENT_BARS[index % ACCENT_BARS.length]}`}
      />
      <CardContent className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <Link
            href={href}
            className="min-w-0 break-words text-base font-semibold outline-none after:absolute after:inset-0"
          >
            {displayName}
          </Link>
          {collection.isDefault ? (
            <Badge variant="secondary">{defaultBadgeLabel}</Badge>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">{cardCountLabel}</p>
        {dueSlot}
        <p className="text-sm text-muted-foreground">{updatedLabel}</p>
        {actions || studyAction ? (
          <div className="relative z-10 mt-auto flex flex-wrap items-center justify-end gap-2">
            {studyAction ? <div className="mr-auto">{studyAction}</div> : null}
            {actions}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
