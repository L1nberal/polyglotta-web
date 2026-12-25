import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/**
 * Static guards for the public surface: prerendering, SEO plumbing, and the
 * privacy/performance rules (no web fonts, no third-party scripts). Static on
 * purpose, in the style of locale-route.test.ts.
 */

const webRoot = process.cwd();
const srcDir = resolve(webRoot, "src");
const appDir = resolve(srcDir, "app");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : [full];
  });
}

const allSources = sourceFiles(srcDir).filter((file) => /\.(tsx?|css)$/.test(file));

function filesContaining(needle: string | RegExp): string[] {
  return allSources
    .filter((file) => {
      const text = read(file);
      return typeof needle === "string" ? text.includes(needle) : needle.test(text);
    })
    .map((file) => relative(srcDir, file));
}

describe("static rendering", () => {
  it("reads the locale cookie only when the URL has no valid locale", () => {
    const request = read(resolve(srcDir, "i18n/request.ts"));

    expect(request).toContain("hasLocale(routing.locales, requested)");
    expect(request.indexOf("cookies()")).toBeGreaterThan(request.indexOf("else"));
  });

  it("moves the landing into the (public) group and sets the locale in both files", () => {
    expect(existsSync(resolve(appDir, "[locale]/page.tsx"))).toBe(false);

    for (const file of ["[locale]/(public)/page.tsx", "[locale]/(public)/layout.tsx"]) {
      expect(read(resolve(appDir, file))).toContain("setRequestLocale");
    }
  });

  it("keeps hreflang with the HTML and sitemap, not the proxy Link header", () => {
    expect(read(resolve(srcDir, "i18n/routing.ts"))).toContain("alternateLinks: false");
  });
});

describe("root layout metadata", () => {
  const layout = read(resolve(appDir, "[locale]/layout.tsx"));

  it("sets metadataBase and generates metadata", () => {
    expect(layout).toContain("metadataBase");
    expect(layout).toContain("generateMetadata");
  });

  it("withholds the server-only namespaces from the client provider", () => {
    // PERF-L1: the namespaces live in client-messages.ts, and each route group layout mounts its
    // own provider with a scoped subset, so the locale layout mounts none.
    const clientMessages = read(resolve(srcDir, "i18n/client-messages.ts"));
    expect(clientMessages).toContain("SERVER_ONLY_NAMESPACES");
    expect(clientMessages).toContain('"legal"');
    expect(clientMessages).toContain('"meta"');
    expect(layout).not.toMatch(/<NextIntlClientProvider|import[^;]*NextIntlClientProvider/);
  });
});

describe("indexing rules", () => {
  it("noindexes signed-in pages and auth pages", () => {
    expect(read(resolve(appDir, "[locale]/(app)/layout.tsx"))).toContain("index: false");
    expect(read(resolve(appDir, "[locale]/(auth)/layout.tsx"))).toContain("index: false");
  });
});

describe("raw HTML injection", () => {
  it("allows dangerouslySetInnerHTML only in the JSON-LD component", () => {
    expect(filesContaining("dangerouslySetInnerHTML")).toEqual(["features/public/JsonLd.tsx"]);
  });
});

describe("privacy and performance guards", () => {
  it("loads no web fonts (D-10)", () => {
    // D-23: the display face goes through next/font (self-hosted), and only app/[locale]/fonts.ts
    // may import it; no hand-written @font-face and no external font host anywhere.
    expect(filesContaining("@font-face")).toEqual([]);
    expect(filesContaining("next/font")).toEqual(["app/[locale]/fonts.ts"]);
  });

  it("loads no externally hosted fonts or scripts except the one Google Analytics tag", () => {
    expect(filesContaining("googletagmanager")).toEqual(["features/public/GoogleAnalytics.tsx"]);
    for (const needle of [
      "google-analytics",
      "fonts.googleapis",
      "fonts.gstatic",
    ]) {
      expect(filesContaining(needle)).toEqual([]);
    }
    expect(filesContaining(/<script\b[^>]*\bsrc\s*=/)).toEqual([]);
  });
});
