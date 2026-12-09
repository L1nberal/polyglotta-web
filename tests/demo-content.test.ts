import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_CONTENT, splitPassage, type DemoContent } from "@/features/landing/demo-content";
import { LOCALES } from "./helpers";

function strings(content: DemoContent): string[] {
  return [
    content.passage,
    ...content.words,
    content.selected,
    ...Object.values(content.card),
  ];
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

describe("hero demo content (D-09)", () => {
  it("has exactly the vi, en and zh entries", () => {
    expect(Object.keys(DEMO_CONTENT).sort()).toEqual([...LOCALES].sort());
  });

  it("shows the Chinese passage on /en and the English passage on /vi and /zh", () => {
    expect(DEMO_CONTENT.en.passageLang).toBe("zh");
    expect(DEMO_CONTENT.vi.passageLang).toBe("en");
    expect(DEMO_CONTENT.zh.passageLang).toBe("en");
  });

  for (const locale of LOCALES) {
    describe(locale, () => {
      const content = DEMO_CONTENT[locale];

      it("lists its words in order of appearance in the passage", () => {
        let cursor = 0;
        for (const word of content.words) {
          const index = content.passage.indexOf(word, cursor);
          expect(index, word).toBeGreaterThanOrEqual(cursor);
          cursor = index + word.length;
        }
      });

      it("selects one of the words and turns it into the card", () => {
        expect(content.words).toContain(content.selected);
        expect(content.card.word).toBe(content.selected);
        expect(content.card.example).toContain(content.selected);
        expect(content.card.exampleLang).toBe(content.passageLang);
      });

      it("holds non-empty NFC strings", () => {
        for (const value of strings(content)) {
          expect(value.length).toBeGreaterThan(0);
          expect(value).toBe(value.normalize("NFC"));
        }
      });

      it("splits into exactly three word segments that rejoin to the passage", () => {
        const segments = splitPassage(content.passage, content.words);
        expect(segments.filter((segment) => segment.word)).toHaveLength(3);
        expect(segments.filter((segment) => segment.word).map((segment) => segment.text)).toEqual(
          [...content.words],
        );
        expect(segments.map((segment) => segment.text).join("")).toBe(content.passage);
      });
    });
  }
});

describe("landing content makes no network call (CLAUDE.md cost constraint, D-09)", () => {
  const files = sourceFiles(resolve(process.cwd(), "src/features/landing"));

  it("scans at least the demo files", () => {
    expect(files.some((file) => file.endsWith("demo-content.ts"))).toBe(true);
  });

  it("calls no fetch and imports no analysis-api", () => {
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/(^|[^\w.])fetch\s*\(/);
      expect(source, file).not.toContain("analysis-api");
    }
  });
});
