import { Badge } from "@/components/ui/badge";
import { cn } from "cn";
import { levelDisplay } from "./levels";
import type { Cefr, Hsk, Level } from "./types";

/**
 * Level -> extra classes for the badge. The one place per-level colors live,
 * so adding the CEFR palette stays a change to this map alone.
 */
export const CEFR_BADGE_CLASSES: Record<Cefr, string> = {
  A1: "border-cefr-a1 bg-cefr-a-fill text-cefr-a-text",
  A2: "border-cefr-a2 bg-cefr-a-fill text-cefr-a-text",
  B1: "border-cefr-b1 bg-cefr-b-fill text-cefr-b-text",
  B2: "border-cefr-b2 bg-cefr-b-fill text-cefr-b-text",
  C1: "border-cefr-c1 bg-cefr-c-fill text-cefr-c-text",
  C2: "border-cefr-c2 bg-cefr-c-fill text-cefr-c-text",
};

/**
 * HSK stage -> the existing CEFR band tokens (1-3 band a, 4-6 band b, 7-9 band
 * c), using the darker per-band border token. No new colour token is added.
 */
export const HSK_BADGE_CLASSES: Record<Hsk, string> = {
  hsk1: "border-cefr-a2 bg-cefr-a-fill text-cefr-a-text",
  hsk2: "border-cefr-a2 bg-cefr-a-fill text-cefr-a-text",
  hsk3: "border-cefr-a2 bg-cefr-a-fill text-cefr-a-text",
  hsk4: "border-cefr-b2 bg-cefr-b-fill text-cefr-b-text",
  hsk5: "border-cefr-b2 bg-cefr-b-fill text-cefr-b-text",
  hsk6: "border-cefr-b2 bg-cefr-b-fill text-cefr-b-text",
  "hsk7-9": "border-cefr-c2 bg-cefr-c-fill text-cefr-c-text",
};

export const LEVEL_BADGE_CLASSES: Record<Level, string> = {
  ...CEFR_BADGE_CLASSES,
  ...HSK_BADGE_CLASSES,
};

type CefrBadgeProps = {
  level: Level;
  /** Localized accessible name, built from the displayed level text. */
  label: string;
  className?: string;
};

/**
 * The level text in a badge: levelDisplay of the stored value ("B1", "HSK 3",
 * "HSK 7-9"). Level is always printed, never color only. An unknown value adds
 * no extra class (the lookup is a literal map).
 */
export function CefrBadge({ level, label, className }: CefrBadgeProps) {
  return (
    <Badge
      variant="outline"
      role="img"
      aria-label={label}
      className={cn(LEVEL_BADGE_CLASSES[level], className)}
    >
      {levelDisplay(level)}
    </Badge>
  );
}
