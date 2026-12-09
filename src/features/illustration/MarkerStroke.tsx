import { cn } from "cn";

/**
 * Sun highlighter stroke under an accent word (D-21, D-22). Server-safe inline SVG,
 * decorative only: aria-hidden, not focusable, no role, no text, no raster, no fetch.
 * The CSS keyframe `marker-draw` draws it left to right once (motion-safe only, so it
 * is fully drawn when the visitor prefers reduced motion). It fills its positioned
 * parent horizontally and is 14px high; the parent decides where it sits.
 *
 * Shape (D-28 #2): a wavy stroke of constant thickness. The bottom edge is the top edge
 * shifted down 5 units, so it never pinches, and every point stays at least 1 unit inside
 * the drawing box, so neither end is clipped when the box is stretched.
 */
export function MarkerStroke({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="100"
      height="14"
      viewBox="0 0 100 14"
      preserveAspectRatio="none"
      className={cn(
        "pointer-events-none h-3.5 w-full origin-left overflow-visible fill-sun motion-safe:animate-marker-draw",
        className,
      )}
    >
      <path d="M2 4 C22 1 38 7 58 4 S86 2 98 4 L98 9 C86 7 78 6 58 9 S22 6 2 9 Z" />
    </svg>
  );
}
