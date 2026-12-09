export type LogoMarkSize = 16 | 20 | 24 | 28 | 32 | 48 | 64;

/**
 * The one source of the P-bubble mark's shapes (D-36, UI-SPEC G-06-3.3), in
 * the 32 x 32 box: a tile with a 25% corner, the letter P whose stem foot is
 * cut at a diagonal like a bubble's tail, a counter hole through the bowl and
 * a sun "voice" dot. The OG image, icon.svg and the apple icon draw from it.
 */
export const LOGO_GEOMETRY = {
  viewBox: "0 0 32 32",
  size: 32,
  tileRadius: 8,
  letter: "M8 6.75H17.5A6.5 6.5 0 0 1 17.5 19.75H13.5V25.25L8 21.25Z",
  counter: { cx: 17.5, cy: 13.25, r: 2.5 },
  dot: { cx: 25.5, cy: 7, r: 2.25 },
} as const;

/** Below this size the voice dot is dropped (minimum legible mark). */
const DOT_MIN_SIZE = 20;

/**
 * Polyglot's brand mark ("P bubble"). Decorative only: server-safe inline
 * SVG, token colours, no stroke, gradient, text, title or role. It always
 * sits next to the visible text "Polyglot", which stays the accessible name.
 * `inverse` is for an indigo or dark surface: the tile turns white and the
 * letter indigo; the counter always takes the tile colour so it reads as a hole.
 */
export function LogoMark({
  size = 28,
  inverse = false,
  className = "",
}: {
  size?: LogoMarkSize;
  inverse?: boolean;
  className?: string;
}) {
  const tile = inverse ? "fill-primary-foreground" : "fill-primary";
  const letter = inverse ? "fill-primary" : "fill-primary-foreground";
  const g = LOGO_GEOMETRY;
  return (
    <svg
      viewBox={g.viewBox}
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-logo-mark=""
      className={`pointer-events-none shrink-0 ${className}`.trim()}
    >
      <rect className={tile} width={g.size} height={g.size} rx={g.tileRadius} />
      <path className={letter} d={g.letter} />
      <circle className={tile} cx={g.counter.cx} cy={g.counter.cy} r={g.counter.r} />
      {size >= DOT_MIN_SIZE ? <circle className="fill-sun" cx={g.dot.cx} cy={g.dot.cy} r={g.dot.r} /> : null}
    </svg>
  );
}
