import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The four bundled subset fonts for the share image (see
 * src/assets/fonts/SUBSETTING.md). Read on the server only; never sent to a
 * browser, so the pages keep system fonts (D-10).
 */

export type OgFontFile = {
  file: string;
  family: "Noto Sans" | "Noto Sans SC";
  weight: 400 | 600;
};

export const OG_FONT_FILES: readonly OgFontFile[] = [
  { file: "NotoSans-400-sub.ttf", family: "Noto Sans", weight: 400 },
  { file: "NotoSans-600-sub.ttf", family: "Noto Sans", weight: 600 },
  { file: "NotoSansSC-400-sub.ttf", family: "Noto Sans SC", weight: 400 },
  { file: "NotoSansSC-600-sub.ttf", family: "Noto Sans SC", weight: 600 },
];

export type OgFont = {
  name: string;
  data: Buffer;
  weight: 400 | 600;
  style: "normal";
};

let fontsPromise: Promise<OgFont[]> | undefined;

/** Reads the fonts once per process; `process.cwd()` is the repo root for next build. */
export function loadOgFonts(): Promise<OgFont[]> {
  fontsPromise ??= Promise.all(
    OG_FONT_FILES.map(async ({ file, family, weight }) => ({
      name: family,
      data: await readFile(join(process.cwd(), "src/assets/fonts", file)),
      weight,
      style: "normal" as const,
    })),
  );
  return fontsPromise;
}
