import type { ComponentProps } from "react";
import { cn } from "cn";

const TONES = {
  coral: "bg-coral",
  teal: "bg-teal",
  sun: "bg-sun",
  violet: "bg-violet",
} as const;

/**
 * Twelve pieces, three per hue, each with a fixed start position (percent of
 * the 192 x 96 box) around the middle. The study recipes scatter them outward
 * once when a session ends; at rest every piece is invisible.
 */
const PIECES: Array<{ tone: keyof typeof TONES; left: number; top: number; size: "sm" | "md" }> = [
  { tone: "coral", left: 44, top: 40, size: "md" },
  { tone: "teal", left: 52, top: 36, size: "sm" },
  { tone: "sun", left: 48, top: 52, size: "md" },
  { tone: "violet", left: 56, top: 46, size: "sm" },
  { tone: "coral", left: 40, top: 48, size: "sm" },
  { tone: "teal", left: 50, top: 44, size: "md" },
  { tone: "sun", left: 46, top: 38, size: "sm" },
  { tone: "violet", left: 54, top: 54, size: "md" },
  { tone: "coral", left: 58, top: 42, size: "md" },
  { tone: "teal", left: 42, top: 54, size: "sm" },
  { tone: "sun", left: 56, top: 38, size: "sm" },
  { tone: "violet", left: 44, top: 44, size: "md" },
];

const SIZES = { sm: "size-1.5", md: "size-2" } as const;

export type ConfettiBurstProps = Omit<ComponentProps<"div">, "children">;

/**
 * Decorative confetti for the study summary (UI-SPEC Illustration system): a
 * 192 x 96 box of twelve small rounded pieces in four palette hues. Every piece
 * is opacity-0 at rest, so the box is invisible until a motion recipe reveals
 * it. Server-safe, text-free, hidden from assistive tech and never interactive;
 * no GSAP here, the recipes find the pieces through data-confetti-piece.
 */
export function ConfettiBurst({ className, ...props }: ConfettiBurstProps) {
  return (
    <div
      {...props}
      aria-hidden="true"
      className={cn("pointer-events-none relative h-24 w-48 shrink-0", className)}
    >
      {PIECES.map((piece, index) => (
        <span
          key={index}
          data-confetti-piece=""
          className={cn(
            "absolute rounded-full opacity-0",
            TONES[piece.tone],
            SIZES[piece.size],
          )}
          style={{ left: `${piece.left}%`, top: `${piece.top}%` }}
        />
      ))}
    </div>
  );
}
