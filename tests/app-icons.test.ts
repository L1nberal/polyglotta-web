import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LOGO_GEOMETRY } from "@/features/illustration/LogoMark";

// Browser tab, bookmark and home-screen icons (plan 06-44, D-36, G-06-3.3).
const appPath = (relative: string) => resolve(process.cwd(), "src/app", relative);
const read = (relative: string) => readFileSync(appPath(relative), "utf8");

/** SHA-256 of the retired coral favicon.ico (15,086 bytes at 15de47a). */
const OLD_FAVICON_SHA256 = "c28fdd2a4f31e2dc64f653962286da5c82a4cdfc518b242d32812c624e9a19a4";

describe("icon.svg", () => {
  it("exists and holds only the four-shape P-bubble mark", () => {
    expect(existsSync(appPath("icon.svg"))).toBe(true);
    const svg = read("icon.svg");

    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).toContain(`viewBox="${LOGO_GEOMETRY.viewBox}"`);
    expect(svg.match(/<rect\b/g)).toHaveLength(1);
    expect(svg).toContain(`rx="${LOGO_GEOMETRY.tileRadius}"`);
    expect(svg.match(/<path\b/g)).toHaveLength(1);
    expect(svg).toContain(`d="${LOGO_GEOMETRY.letter}"`);
    expect(svg.match(/<circle\b/g)).toHaveLength(2);
  });

  it("carries no text, script or external reference", () => {
    const svg = read("icon.svg");

    expect(svg).not.toMatch(/<(text|script|image|use|style|foreignObject)\b/i);
    expect(svg).not.toMatch(/(href|src)\s*=/i);
    expect(svg).not.toMatch(/url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  });
});

describe("apple-icon.tsx", () => {
  it("is a 180x180 PNG image route with a default function", async () => {
    const icon = await import("@/app/apple-icon");

    expect(icon.size).toEqual({ width: 180, height: 180 });
    expect(icon.contentType).toBe("image/png");
    expect(typeof icon.default).toBe("function");
  });

  it("draws the mark from LOGO_GEOMETRY", () => {
    expect(read("apple-icon.tsx")).toContain("LOGO_GEOMETRY");
  });
});

describe("favicon.ico", () => {
  it("is no longer the coral favicon: absent, or a 16, 32 and 48px ICO", () => {
    const file = appPath("favicon.ico");
    if (!existsSync(file)) return;

    const bytes = readFileSync(file);
    expect(createHash("sha256").update(bytes).digest("hex")).not.toBe(OLD_FAVICON_SHA256);

    expect(bytes.readUInt16LE(0)).toBe(0); // reserved
    expect(bytes.readUInt16LE(2)).toBe(1); // type: icon
    const count = bytes.readUInt16LE(4);
    const widths = Array.from({ length: count }, (_, index) => bytes[6 + index * 16] || 256);
    expect(widths).toEqual(expect.arrayContaining([16, 32, 48]));
  });
});

describe("proxy matcher", () => {
  const proxy = readFileSync(resolve(process.cwd(), "src/proxy.ts"), "utf8");
  const matcher = proxy.match(/matcher:\s*"([^"]+)"/)?.[1]?.replace(/\\\\/g, "\\") ?? "";
  const lookahead = matcher.match(/\(\?!([^)]*)\)/)?.[1] ?? "";

  it("keeps the api, trpc, _next and _vercel exclusions", () => {
    expect(matcher).toContain("api|trpc|_next|_vercel");
  });

  it("excludes the extension-less apple-icon route inside the negative lookahead", () => {
    expect(lookahead.split("|")).toContain("apple-icon");
  });

  it("still locale-routes real pages and skips the icon routes", () => {
    const pattern = new RegExp(`^${matcher}$`);

    for (const path of ["/", "/vi", "/en/sign-in", "/zh/privacy", "/saved"]) {
      expect(pattern.test(path), path).toBe(true);
    }
    for (const path of ["/apple-icon", "/icon.svg", "/favicon.ico", "/api/health", "/_next/x"]) {
      expect(pattern.test(path), path).toBe(false);
    }
  });
});
