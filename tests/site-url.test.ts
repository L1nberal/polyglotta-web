import { describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_URL,
  DEPLOY_MARKERS,
  assertBuildSiteUrl,
  isLoopbackHost,
  parseSiteOrigin,
} from "../src/lib/site-url";

describe("parseSiteOrigin", () => {
  it("returns the origin without a trailing slash and trims whitespace", () => {
    expect(parseSiteOrigin("https://example.test/")).toBe("https://example.test");
    expect(parseSiteOrigin(" https://example.test ")).toBe("https://example.test");
  });

  it("throws for anything that is not an absolute http(s) URL", () => {
    expect(() => parseSiteOrigin("ftp://x")).toThrow("absolute http(s) URL");
    expect(() => parseSiteOrigin("not a url")).toThrow("absolute http(s) URL");
  });
});

describe("isLoopbackHost", () => {
  it.each([
    "localhost",
    "app.localhost",
    "127.0.0.1",
    "127.1.2.3",
    "[::1]",
    "::1",
    "0.0.0.0",
  ])("treats %s as loopback", (host) => {
    expect(isLoopbackHost(host)).toBe(true);
  });

  it.each(["example.test", "localhost.example.com", "128.0.0.1", "polyglot.example"])(
    "does not treat %s as loopback",
    (host) => {
      expect(isLoopbackHost(host)).toBe(false);
    },
  );
});

describe("assertBuildSiteUrl", () => {
  it("fails when the origin is unset or blank", () => {
    expect(() => assertBuildSiteUrl({})).toThrow("NEXT_PUBLIC_SITE_URL must be set");
    expect(() => assertBuildSiteUrl({ NEXT_PUBLIC_SITE_URL: "  " })).toThrow(
      "NEXT_PUBLIC_SITE_URL must be set",
    );
  });

  it("still fails for a malformed or non-http(s) origin", () => {
    expect(() => assertBuildSiteUrl({ NEXT_PUBLIC_SITE_URL: "ftp://example.test" })).toThrow(
      "absolute http(s) URL",
    );
    expect(() => assertBuildSiteUrl({ NEXT_PUBLIC_SITE_URL: "nope" })).toThrow(
      "absolute http(s) URL",
    );
  });

  it("allows a loopback origin on a developer machine with a local-origin warning", () => {
    const result = assertBuildSiteUrl({ NEXT_PUBLIC_SITE_URL: DEFAULT_SITE_URL });
    expect(result.origin).toBe("http://localhost:3000");
    expect(result.warning).toContain("local origin");
  });

  it.each([
    ["CI", "true"],
    ["CI", "1"],
    ["VERCEL", "1"],
    ["RENDER", "true"],
    ["NETLIFY", "true"],
    ["CF_PAGES", "1"],
  ])("refuses a loopback origin when %s=%s", (marker, value) => {
    expect(() =>
      assertBuildSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:4317", [marker]: value }),
    ).toThrow("ALLOW_LOCAL_SITE_URL");
  });

  it("treats a marker set to 0, false or blank as unset", () => {
    for (const value of ["0", "false", "FALSE", ""]) {
      const result = assertBuildSiteUrl({
        NEXT_PUBLIC_SITE_URL: "http://localhost:4317",
        CI: value,
      });
      expect(result.origin).toBe("http://localhost:4317");
      expect(result.warning).toContain("local origin");
    }
  });

  it("lets ALLOW_LOCAL_SITE_URL=1 opt a local-only CI build in, with the warning", () => {
    const result = assertBuildSiteUrl({
      NEXT_PUBLIC_SITE_URL: "http://localhost:4317",
      CI: "true",
      ALLOW_LOCAL_SITE_URL: "1",
    });
    expect(result.origin).toBe("http://localhost:4317");
    expect(result.warning).toContain("local origin");
  });

  it("does not accept ALLOW_LOCAL_SITE_URL values other than exactly 1", () => {
    expect(() =>
      assertBuildSiteUrl({
        NEXT_PUBLIC_SITE_URL: "http://localhost:4317",
        CI: "true",
        ALLOW_LOCAL_SITE_URL: "true",
      }),
    ).toThrow("ALLOW_LOCAL_SITE_URL");
  });

  it("accepts a public origin in CI with no warning", () => {
    const result = assertBuildSiteUrl({
      NEXT_PUBLIC_SITE_URL: "https://polyglot.example",
      CI: "true",
    });
    expect(result).toEqual({ origin: "https://polyglot.example" });
    expect(result.warning).toBeUndefined();
  });

  it("lists the deploy markers", () => {
    expect([...DEPLOY_MARKERS]).toEqual(["CI", "VERCEL", "RENDER", "NETLIFY", "CF_PAGES"]);
  });
});
