import { ImageResponse } from "next/og";
import type { Locale } from "@/i18n/routing";
import { LOGO_GEOMETRY } from "@/features/illustration/LogoMark";
import { loadOgFonts } from "./load-fonts";
import { ogCopy } from "./og-copy";

/**
 * The social share image (D-14, D-21, D-34, D-36, UI-SPEC "Share images"):
 * 1200x630, ice canvas, three flat tint circles kept clear of the headline
 * column, the P-bubble mark (a Satori svg drawn from LOGO_GEOMETRY) with the
 * brand, the hero headline, the first tagline sentence, the indigo scan line
 * and three tinted language pills (D-26: the mark and the scan line are the
 * indigo primary #2F27CE). Satori only understands inline flexbox styles for
 * html elements. Node runtime only (the bundled fonts are read with fs). Fonts
 * stay Noto only; every string comes from ogCopy.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;

const CANVAS = "#F5F7FF";
const INK = "#1E2147";
const MUTED = "#555B80";
/** The brand primary (D-26): the mark tile and the scan line. */
const INDIGO = "#2F27CE";
const WHITE = "#FFFFFF";
const SUN = "#FFC857";
/** Pill tints in the order of ogCopy().languages: vi, en, zh. */
const PILL_TINTS = ["#FFF0C2", "#D6F2EE", "#EAE3FF"] as const;

/** Flat decorative circle; absolute, behind the text column. */
function Circle({
  size,
  color,
  top,
  left,
  right,
  bottom,
}: {
  size: number;
  color: string;
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        display: "flex",
        width: size,
        height: size,
        borderRadius: 9999,
        backgroundColor: color,
        // Satori rejects undefined style values, so set only the edges given.
        ...(top === undefined ? {} : { top }),
        ...(left === undefined ? {} : { left }),
        ...(right === undefined ? {} : { right }),
        ...(bottom === undefined ? {} : { bottom }),
      }}
    />
  );
}

/**
 * The 64px P-bubble brand mark (D-36) as a Satori svg: the tile, the letter, the
 * counter hole and the sun voice dot, all from LOGO_GEOMETRY. Satori has no CSS
 * classes, so every fill is a literal attribute.
 */
function OgMark() {
  const g = LOGO_GEOMETRY;
  return (
    <svg width={64} height={64} viewBox={g.viewBox}>
      <rect width={g.size} height={g.size} rx={g.tileRadius} fill={INDIGO} />
      <path d={g.letter} fill={WHITE} />
      <circle cx={g.counter.cx} cy={g.counter.cy} r={g.counter.r} fill={INDIGO} />
      <circle cx={g.dot.cx} cy={g.dot.cy} r={g.dot.r} fill={SUN} />
    </svg>
  );
}

export async function renderOgImage(locale: Locale): Promise<ImageResponse> {
  const copy = ogCopy(locale);

  const element = (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        padding: 80,
        backgroundColor: CANVAS,
        fontFamily: "Noto Sans, Noto Sans SC",
      }}
    >
      {/* Decorative circles: all start right of the 860px headline column (x 940). */}
      <Circle size={420} color="#DDDEF9" top={-160} right={-160} />
      <Circle size={260} color="#EAE3FF" bottom={-80} right={-80} />
      <Circle size={180} color="#FFF0C2" top={-60} left={700} />

      <div style={{ display: "flex", alignItems: "center" }}>
        <OgMark />
        <div
          style={{ display: "flex", marginLeft: 16, fontSize: 40, fontWeight: 600, color: INK }}
        >
          {copy.brand}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          maxWidth: 860,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 72,
            fontWeight: 600,
            letterSpacing: -1,
            lineHeight: 1.15,
            color: INK,
          }}
        >
          {copy.headline}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: 32,
            fontWeight: 400,
            lineHeight: 1.4,
            color: MUTED,
          }}
        >
          {copy.tagline}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
        <div
          style={{
            display: "flex",
            height: 48,
            backgroundImage: "linear-gradient(to bottom, rgba(47,39,206,0), rgba(47,39,206,0.18))",
          }}
        />
        <div style={{ display: "flex", height: 6, backgroundColor: INDIGO }} />
        <div style={{ display: "flex", marginTop: 24 }}>
          {copy.languages.map((name, index) => (
            <div
              key={name}
              style={{
                display: "flex",
                marginLeft: index === 0 ? 0 : 16,
                padding: "12px 24px",
                fontSize: 28,
                fontWeight: 600,
                color: INK,
                backgroundColor: PILL_TINTS[index % PILL_TINTS.length],
                borderRadius: 999,
              }}
            >
              {name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return new ImageResponse(element, { ...OG_SIZE, fonts: await loadOgFonts() });
}
