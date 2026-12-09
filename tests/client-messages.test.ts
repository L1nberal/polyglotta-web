import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PUBLIC_CLIENT_NAMESPACES,
  SERVER_ONLY_NAMESPACES,
  clientMessagesFor,
} from "@/i18n/client-messages";
import { LOCALES, loadCatalog } from "./helpers";

/**
 * PERF-L1 (G-06-4, D-15): the client message payload is scoped per route group so the public
 * pages stop serializing the learning app's catalog into their HTML. Auth and app pages keep
 * the set they always had: every namespace except the two only server components read.
 */

const WEB_ROOT = process.cwd();
const SRC = join(WEB_ROOT, "src");
const APP_DIR = join(SRC, "app", "[locale]");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else if (/\.(ts|tsx)$/.test(entry)) files.push(path);
  }
  return files;
}

describe("client message scope (PERF-L1)", () => {
  it("keeps the legal and meta namespaces server-only", () => {
    expect([...SERVER_ONLY_NAMESPACES].sort()).toEqual(["legal", "meta"]);
  });

  it("sends no namespace to the public group today", () => {
    expect(PUBLIC_CLIENT_NAMESPACES).toEqual([]);
    for (const locale of LOCALES) {
      expect(clientMessagesFor(loadCatalog(locale), "public")).toEqual({});
    }
  });

  it.each(["app", "auth"] as const)("keeps today's client set for the %s group", (group) => {
    for (const locale of LOCALES) {
      const catalog = loadCatalog(locale);
      const expected = Object.keys(catalog)
        .filter((namespace) => !["legal", "meta"].includes(namespace))
        .sort();
      const scoped = clientMessagesFor(catalog, group);
      expect(Object.keys(scoped).sort()).toEqual(expected);
      for (const namespace of expected) expect(scoped[namespace]).toBe(catalog[namespace]);
      expect(scoped).not.toHaveProperty("legal");
      expect(scoped).not.toHaveProperty("meta");
    }
  });

  it("never lets a public client component read a namespace the public group does not send", () => {
    const offenders: string[] = [];
    for (const dir of ["features/landing", "features/public"]) {
      for (const file of walk(join(SRC, ...dir.split("/")))) {
        const source = read(file);
        if (!/^\s*["']use client["']/m.test(source)) continue;
        if (!/\b(useTranslations|useMessages)\b/.test(source)) continue;
        const namespaces = [...source.matchAll(/useTranslations\(\s*["']([\w.]+)["']/g)].map(
          (m) => m[1].split(".")[0],
        );
        const allowed = namespaces.length > 0 && namespaces.every((n) => PUBLIC_CLIENT_NAMESPACES.includes(n));
        if (!allowed) offenders.push(relative(SRC, file).split(sep).join("/"));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("mounts no provider in the locale layout and exactly one in each group layout", () => {
    const count = (path: string) =>
      (read(path).match(/<NextIntlClientProvider\b/g) ?? []).length;

    expect(count(join(APP_DIR, "layout.tsx"))).toBe(0);

    for (const group of ["public", "app", "auth"] as const) {
      const path = join(APP_DIR, `(${group})`, "layout.tsx");
      expect(count(path)).toBe(1);
      expect(read(path)).toContain(`clientMessagesFor(`);
      expect(read(path)).toMatch(new RegExp(`clientMessagesFor\\([^)]*"${group}"\\)`));
    }
  });
});
