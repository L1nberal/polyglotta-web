import { cn } from "cn";

export type BlobTint = "coral" | "teal" | "sun" | "violet";

const FILL: Record<BlobTint, string> = {
  coral: "fill-coral-tint",
  teal: "fill-teal-tint",
  sun: "fill-sun-tint",
  violet: "fill-violet-tint",
};

/**
 * Organic flat-tint blob (D-21). Server-safe inline SVG, token colour only, no blur.
 * Decorative: aria-hidden, not focusable, no role, no text. `size` is the width and
 * height in px (128 to 384 by contract).
 */
export function Blob({
  tint,
  size = 256,
  className,
}: {
  tint: BlobTint;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={cn("pointer-events-none shrink-0", FILL[tint], className)}
    >
      <path d="M44 28C74-2 134 2 164 32c28 28 40 66 24 100-14 30-46 48-80 52-34 4-70-8-88-38C-2 112 4 58 44 28Z" />
    </svg>
  );
}
