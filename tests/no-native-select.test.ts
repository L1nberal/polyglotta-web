import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** D-27: every select is the shadcn Select; no platform select tag or retired component stays in the app. */
const SRC = join(__dirname, "../src");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? walk(join(dir, item.name)) : [join(dir, item.name)],
  );
}

const FORBIDDEN = ["<select", "NativeSelect", "native-select"];

describe("no platform select under src (D-27)", () => {
  it("has no file that contains the platform select tag or the retired component", () => {
    const files = walk(SRC);

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(file, "utf8");

      for (const needle of FORBIDDEN) {
        expect(text.includes(needle), `${file} contains ${needle}`).toBe(false);
      }
    }
  });

  it("keeps the retired component file deleted", () => {
    expect(existsSync(join(SRC, "components/ui/native-select.tsx"))).toBe(false);
  });
});
