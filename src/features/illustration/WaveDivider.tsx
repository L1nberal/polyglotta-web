export type WaveBand = "band-sky" | "band-teal" | "band-violet";

const FILL: Record<WaveBand, string> = {
  "band-sky": "fill-band-sky",
  "band-teal": "fill-band-teal",
  "band-violet": "fill-band-violet",
};

/**
 * One full-width wave, 48px high, filled with the colour of the section that
 * follows it (D-21). Decorative inline SVG, no text. `flip` turns the wave
 * upside down for a divider that sits below its band.
 */
export function WaveDivider({
  band = "band-sky",
  flip = false,
  className = "",
}: {
  band?: WaveBand;
  flip?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 1440 48"
      preserveAspectRatio="none"
      width="100%"
      height={48}
      aria-hidden="true"
      focusable="false"
      data-wave-band={band}
      className={`pointer-events-none block h-12 w-full ${flip ? "-scale-y-100" : ""} ${className}`.trim()}
    >
      <path
        className={FILL[band]}
        d="M0 48V24C120 4 240 4 360 20C520 40 640 40 800 22C960 4 1100 6 1240 22C1320 31 1390 33 1440 28V48Z"
      />
    </svg>
  );
}
