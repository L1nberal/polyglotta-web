import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * D-34: the warm cream and peach palette is retired for good (G-06-3.1). This scan walks every file
 * under src and names any that brings a retired hex, the warm shadow base or the old words
 * back, so a later change cannot reintroduce them unnoticed (T-06-90).
 */

const SRC = join(__dirname, "../src");

const RETIRED_HEXES = ["#FFF8EE", "#FFF1DC", "#2A1F17", "#6B5646", "#EADBC8", "#A8896A", "#FCF4EA", "#FFE7B3"];
/** The warm shadow and dim base, in the space-separated rgb() form the cool `rgb(30 33 71)` replaced. */
const WARM_SHADOW_BASE = /rgb\(\s*42[\s,]+31[\s,]+23\b/i;
const OLD_WORDS = /\b(cream|peach)\b/i;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? walk(join(dir, item.name)) : [join(dir, item.name)],
  );

const FILES = walk(SRC).filter((file) => /\.(tsx?|css|mdx?|json|svg)$/i.test(file));
const textOf = (file: string): string => readFileSync(file, "utf8");

describe("no warm palette under src (D-34, T-06-90)", () => {
  it("scans the source tree (a guard against an empty walk)", () => {
    expect(FILES.length).toBeGreaterThan(100);
  });

  it.each(RETIRED_HEXES)("no file contains the retired colour %s", (hex) => {
    const offenders = FILES.filter((file) => textOf(file).toLowerCase().includes(hex.toLowerCase()));
    expect(offenders, `${hex} found in ${offenders.join(", ")}`).toEqual([]);
  });

  it("no file contains the warm shadow base rgb(42 31 23)", () => {
    const offenders = FILES.filter((file) => WARM_SHADOW_BASE.test(textOf(file)));
    expect(offenders, `warm shadow base found in ${offenders.join(", ")}`).toEqual([]);
  });

  it("no file uses the words cream or peach", () => {
    const offenders = FILES.filter((file) => OLD_WORDS.test(textOf(file)));
    expect(offenders, `cream or peach found in ${offenders.join(", ")}`).toEqual([]);
  });
});
