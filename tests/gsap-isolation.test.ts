import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Static import graph guard for GSAP (D-05, D-15, D-25, T-06-16): GSAP may be anywhere in the
 * product, but only behind a lazy root. Every lazy root is a "use client" module that exactly
 * one loader references through dynamic(() => import("./Root").catch(() => ({ default: () => null })),
 * { ssr: false }), so GSAP is never part of first-load JS and a blocked chunk renders nothing.
 */

const WEB_ROOT = process.cwd();
const SRC = join(WEB_ROOT, "src");

/**
 * The eleven UI-SPEC GSAP importers (G-06-3.4 adds MarqueeMotion, MascotMotion and HeroRideMotion
 * to the original set). Every module exists now, so the test below asserts exact equality with the
 * real importers (D-25, D-37): no module is skipped and none may be added without editing this list.
 */
const GSAP_IMPORTERS_ALLOWED = [
  "features/landing/HeroWordsMotion.tsx",
  "features/landing/HeroDemoMotion.tsx",
  "features/landing/HowSceneMotion.tsx",
  "features/landing/ParallaxMotion.tsx",
  "features/landing/SectionReveals.tsx",
  "features/landing/MarqueeMotion.tsx",
  "features/landing/MascotMotion.tsx",
  "features/landing/HeroRideMotion.tsx",
  "features/tour/TourSpotlight.tsx",
  "features/motion/AppMotion.tsx",
  "features/motion/AuthMotion.tsx",
];
/** Each lazy root and the one loader file allowed to reference it (only inside the loader shape). */
const LAZY_ROOT_LOADERS: Record<string, string> = {
  HeroWordsMotion: "features/landing/LandingMotion.tsx",
  HeroDemoMotion: "features/landing/LandingMotion.tsx",
  HowSceneMotion: "features/landing/LandingMotion.tsx",
  ParallaxMotion: "features/landing/LandingMotion.tsx",
  SectionReveals: "features/landing/LandingMotion.tsx",
  MarqueeMotion: "features/landing/LandingMotion.tsx",
  MascotMotion: "features/landing/LandingMotion.tsx",
  HeroRideMotion: "features/landing/LandingMotion.tsx",
  FirstEntryTour: "features/tour/TourLoader.tsx",
  AppMotion: "features/motion/AppMotionLoader.tsx",
  AuthMotion: "features/motion/AuthMotionLoader.tsx",
};
const LAZY_ROOTS = Object.keys(LAZY_ROOT_LOADERS);

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else if (/\.(ts|tsx)$/.test(name)) files.push(path);
  }
  return files;
}

const files = walk(SRC).map((path) => ({
  path,
  rel: relative(SRC, path).split(sep).join("/"),
  source: readFileSync(path, "utf8"),
}));

/** Specifiers of static `import ... from "x"`, `import "x"` and `export ... from "x"`. */
function staticSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const re = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;
  for (const match of source.matchAll(re)) specs.push(match[1]!);
  return specs;
}

/** Specifiers of dynamic `import("x")` calls. */
function dynamicSpecifiers(source: string): string[] {
  return Array.from(source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g), (m) => m[1]!);
}

const isGsapSpecifier = (spec: string) =>
  spec === "gsap" || spec.startsWith("gsap/") || spec === "@gsap/react" || spec.startsWith("@gsap/react/");

const isLazyRootSpecifier = (spec: string) =>
  LAZY_ROOTS.some((root) => spec === `./${root}` || spec.endsWith(`/${root}`));

const gsapImporters = files.filter(({ source }) =>
  [...staticSpecifiers(source), ...dynamicSpecifiers(source)].some(isGsapSpecifier),
);

describe("gsap isolation (static import graph)", () => {
  it("is imported by exactly the eleven allowlisted lazy motion modules (D-25, D-37)", () => {
    const importers = gsapImporters.map((f) => f.rel).sort();
    expect(GSAP_IMPORTERS_ALLOWED).toHaveLength(11);
    expect(importers, "GSAP importers differ from the allow-list").toEqual([...GSAP_IMPORTERS_ALLOWED].sort());
  });

  it("starts every GSAP importer with 'use client'", () => {
    for (const file of gsapImporters) {
      const withoutComments = file.source.replace(/^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/, "");
      expect(withoutComments, file.rel).toMatch(/^["']use client["']/);
    }
  });

  it("is never statically imported by anything that reaches a lazy root", () => {
    for (const file of files) {
      const offenders = staticSpecifiers(file.source).filter(isLazyRootSpecifier);
      expect(offenders, `${file.rel} statically imports a lazy GSAP root`).toEqual([]);
    }
  });

  it("references each lazy root only through dynamic(() => import(...).catch(...), { ssr: false })", () => {
    for (const root of LAZY_ROOTS) {
      // Every root has its module now (no root is skipped any more).
      const rootExists = files.some((f) => f.rel.endsWith(`/${root}.tsx`));
      expect(rootExists, `${root} module file`).toBe(true);

      const loader = files.find((f) => f.rel === LAZY_ROOT_LOADERS[root]);
      expect(loader, `${root} loader`).toBeDefined();
      const mentions = loader!.source.match(new RegExp(`["']\\./${root}["']`, "g")) ?? [];
      const guarded =
        loader!.source.match(
          new RegExp(
            `dynamic\\(\\s*\\(\\)\\s*=>\\s*import\\(\\s*["']\\./${root}["']\\s*\\)` +
              `\\s*\\.catch\\(\\s*\\(\\)\\s*=>\\s*\\(\\{\\s*default:\\s*\\(\\)\\s*=>\\s*null,?\\s*\\}\\)\\s*\\)` +
              `\\s*,\\s*\\{\\s*ssr:\\s*false,?\\s*\\}\\s*,?\\s*\\)`,
            "g",
          ),
        ) ?? [];
      expect(mentions.length, `${root} mentions`).toBe(1);
      expect(guarded.length, `${root} dynamic ssr:false calls with a .catch fallback`).toBe(1);
    }
    // And nothing other than a root's own loader may even import it dynamically.
    for (const file of files) {
      const foreign = dynamicSpecifiers(file.source).filter((spec) =>
        LAZY_ROOTS.some(
          (root) =>
            LAZY_ROOT_LOADERS[root] !== file.rel && (spec === `./${root}` || spec.endsWith(`/${root}`)),
        ),
      );
      expect(foreign, file.rel).toEqual([]);
    }
  });

  it("makes every GSAP importer a lazy root or reachable only from lazy roots", () => {
    for (const file of gsapImporters) {
      const isLazyRoot = LAZY_ROOTS.some((root) => file.rel.endsWith(`/${root}.tsx`));
      if (isLazyRoot) continue;
      const base = file.rel.replace(/\.(ts|tsx)$/, "").split("/").pop()!;
      const importers = files.filter((other) =>
        staticSpecifiers(other.source).some((spec) => spec === `./${base}` || spec.endsWith(`/${base}`)),
      );
      for (const importer of importers) {
        expect(
          LAZY_ROOTS.some((root) => importer.rel.endsWith(`/${root}.tsx`)),
          `${file.rel} is imported by non-lazy ${importer.rel}`,
        ).toBe(true);
      }
    }
  });

  it("keeps landing modules out of the app, auth and shared feature folders (D-25 folder rule)", () => {
    const guardedPrefixes = [
      "app/[locale]/(app)/",
      "app/[locale]/(auth)/",
      ...["shell", "analysis", "collections", "study", "onboarding", "auth", "motion", "illustration"].map(
        (dir) => `features/${dir}/`,
      ),
    ];
    const guarded = files.filter(({ rel }) => guardedPrefixes.some((prefix) => rel.startsWith(prefix)));
    expect(guarded.length).toBeGreaterThan(0);
    for (const file of guarded) {
      const specs = [...staticSpecifiers(file.source), ...dynamicSpecifiers(file.source)];
      const offenders = specs.filter(
        (spec) => spec.includes("features/landing") || spec.includes("/landing/") || spec.endsWith("/landing"),
      );
      expect(offenders, `${file.rel} reaches the landing feature`).toEqual([]);
    }
  });

  it("lets only the (app) and (auth) layouts reference features/motion, and only its loaders", () => {
    const referencesMotion = (spec: string) =>
      /features\/motion(\/|$)/.test(spec) || /^\.{1,2}\/(.*\/)?motion(\/|$)/.test(spec);
    const allowed: Record<string, string> = {
      "app/[locale]/(app)/layout.tsx": "AppMotionLoader",
      "app/[locale]/(auth)/layout.tsx": "AuthMotionLoader",
    };
    for (const file of files) {
      if (file.rel.startsWith("features/motion/")) continue;
      const specs = [...staticSpecifiers(file.source), ...dynamicSpecifiers(file.source)].filter(referencesMotion);
      if (specs.length === 0) continue;
      const loader = allowed[file.rel];
      expect(loader, `${file.rel} may not reference features/motion`).toBeDefined();
      for (const spec of specs) {
        expect(spec.endsWith(`/${loader}`), `${file.rel} references ${spec}, expected ${loader}`).toBe(true);
      }
    }
  });

  it("pins gsap and @gsap/react to exact versions", () => {
    const pkg = JSON.parse(readFileSync(join(WEB_ROOT, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies.gsap).toBe("3.15.0");
    expect(pkg.dependencies["@gsap/react"]).toBe("2.1.2");
  });
});
