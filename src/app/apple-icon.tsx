import { ImageResponse } from "next/og";
import { LOGO_GEOMETRY } from "@/features/illustration/LogoMark";

/**
 * The iOS home-screen icon (D-36): the P-bubble mark on a full-bleed indigo
 * square. No rounding: iOS rounds the corners itself. The letter, counter and
 * sun dot come from LOGO_GEOMETRY, scaled by 180/32 into the 180px square.
 */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const INDIGO = "#2F27CE";
const WHITE = "#FFFFFF";
const SUN = "#FFC857";

export default function AppleIcon() {
  const g = LOGO_GEOMETRY;
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", backgroundColor: INDIGO }}>
        <svg width={size.width} height={size.height} viewBox={g.viewBox}>
          <path d={g.letter} fill={WHITE} />
          <circle cx={g.counter.cx} cy={g.counter.cy} r={g.counter.r} fill={INDIGO} />
          <circle cx={g.dot.cx} cy={g.dot.cy} r={g.dot.r} fill={SUN} />
        </svg>
      </div>
    ),
    { ...size },
  );
}
