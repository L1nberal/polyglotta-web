/**
 * Three rotated flashcards fanned out in a 192 x 128 box (D-21): white card,
 * border-token edge, text bars (one coral, one teal on the front card). Each
 * card carries `data-fan-card` so later motion plans can spread them. Decorative
 * inline SVG with no text.
 */
export function CardFan({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 192 128"
      width={192}
      height={128}
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none shrink-0 ${className}`.trim()}
    >
      <g data-fan-card="" transform="rotate(-14 96 72)" style={{ transformOrigin: "96px 72px" }}>
        <rect x="52" y="20" width="88" height="88" rx="14" className="fill-card stroke-border" strokeWidth="2" />
        <rect x="64" y="36" width="44" height="8" rx="4" className="fill-border" />
        <rect x="64" y="52" width="60" height="8" rx="4" className="fill-border" />
      </g>
      <g data-fan-card="" transform="rotate(12 96 72)" style={{ transformOrigin: "96px 72px" }}>
        <rect x="52" y="20" width="88" height="88" rx="14" className="fill-card stroke-border" strokeWidth="2" />
        <rect x="64" y="36" width="52" height="8" rx="4" className="fill-border" />
        <rect x="64" y="52" width="36" height="8" rx="4" className="fill-border" />
      </g>
      <g data-fan-card="" style={{ transformOrigin: "96px 72px" }}>
        <rect x="52" y="16" width="88" height="96" rx="14" className="fill-card stroke-border" strokeWidth="2" />
        <rect x="66" y="34" width="60" height="10" rx="5" className="fill-coral" />
        <rect x="66" y="54" width="44" height="8" rx="4" className="fill-teal" />
        <rect x="66" y="70" width="56" height="8" rx="4" className="fill-border" />
        <rect x="66" y="86" width="32" height="8" rx="4" className="fill-border" />
      </g>
    </svg>
  );
}
