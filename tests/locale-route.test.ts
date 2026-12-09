import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The locale segment is the contract every later phase depends on: the
 * onboarding wizard, the language switcher and every content page hang off
 * `/{locale}/...`. These assertions are static on purpose — they guard the
 * route structure without pulling the whole Next.js server into a unit test.
 */

const appDir = resolve(process.cwd(), "src/app");

function read(relativePath: string): string {
  return readFileSync(resolve(appDir, relativePath), "utf8");
}

describe("locale route structure", () => {
  it("serves the landing page from the (public) group under the [locale] segment", () => {
    const page = read("[locale]/(public)/page.tsx");

    expect(page).toContain("params");
    expect(page).toContain("locale");
    expect(page).toContain("generateMetadata");
  });

  it("serves the signup page under the [locale] segment", () => {
    const page = read("[locale]/(auth)/signup/page.tsx");

    expect(page).toContain("params");
    expect(page).toContain("locale");
    expect(page).toContain("AuthCard");
  });

  it("reads the locale from the route params in the layout", () => {
    const layout = read("[locale]/layout.tsx");

    expect(layout).toContain("params");
    expect(layout).toContain("locale");
  });

  it("keeps the auth pages inside the (auth) route group", () => {
    const page = read("[locale]/(auth)/signup/page.tsx");

    // The route group must not leak into the URL — it is a grouping
    // convention, not a path segment.
    expect(page).not.toContain("(auth)");
  });
});
