#!/usr/bin/env node
// Post-build GSAP size budgets (D-15, D-25, T-06-64). No dependencies; paths are resolved from this
// script's location so it runs from any working directory. All sizes are gzip bytes from
// zlib.gzipSync at the default level, so they match motion-budget-baseline.json.
//
//   eager = build-manifest.json rootMainFiles + every entryJSFiles list in the route's
//           page_client-reference-manifest.js (deduplicated by file)
//   lazy  = union of the files in the route's react-loadable-manifest.json (next/dynamic chunks)
//
// Budgets (UI-SPEC "Performance guardrails"):
//   - landing lazy motion chunks            <= 64 KB gzip (G-06-3: SplitText and the new scenes)
//   - app and auth routes' lazy chunks      <= 45 KB gzip, and no ScrollTrigger or SplitText plugin in them
//   - app and auth routes' eager first-load <= 2 KB gzip above the beforeLoaders baseline, once
//     plans 06-23 (app) and 06-26 (auth) record it with --record-before-loaders app|auth
//
// Usage: node check-motion-budget.mjs [--record-before-loaders app|auth]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";

const scriptsDir = fileURLToPath(new URL(".", import.meta.url));
const nextDir = join(scriptsDir, "..", ".next");
const appDir = join(nextDir, "server", "app");
const baselinePath = join(scriptsDir, "motion-budget-baseline.json");

const LANDING_LAZY_MAX = 65_536; // 64 KB
const APP_AUTH_LAZY_MAX = 46_080; // 45 KB
const EAGER_DELTA_MAX = 2_048; // 2 KB
// GSAP core itself mentions "ScrollTrigger" (its scrollTrigger vars hook), so that word marks every core
// chunk. `scrollerProxy` is a static ScrollTrigger API name that only the plugin's own code contains.
const SCROLLTRIGGER_MARKER = "scrollerProxy";
// `reduceWhiteSpace` is a SplitText option key (survives minification) found in no other GSAP file, so
// it marks the SplitText plugin chunk, which only the landing page may load (G-06-3 M5).
const SPLITTEXT_MARKER = "reduceWhiteSpace";

/** Short name -> page path relative to .next/server/app. */
const ROUTES = {
  landing: "[locale]/(public)/page",
  "sign-in": "[locale]/(auth)/sign-in/page",
  signup: "[locale]/(auth)/signup/page",
  onboarding: "[locale]/(auth)/onboarding/page",
  analyze: "[locale]/(app)/analyze/page",
  collections: "[locale]/(app)/collections/page",
  collection: "[locale]/(app)/collections/[collectionId]/page",
  study: "[locale]/(app)/collections/[collectionId]/study/page",
};
const GROUPS = {
  app: ["analyze", "collections", "collection", "study"],
  auth: ["sign-in", "signup", "onboarding"],
};
/** Routes whose lazy motion chunks are budgeted at APP_AUTH_LAZY_MAX (analyze also carries the tour chunk). */
const LAZY_BUDGETED = ["collections", "collection", "study", "sign-in", "signup", "onboarding"];

function fail(message) {
  console.error(`MOTION-BUDGET FAIL: ${message}`);
  process.exit(1);
}

function readJson(file, what) {
  if (!existsSync(file)) fail(`${what} not found at ${file}; run next build first`);
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    return fail(`${what} is not valid JSON (${error.message})`);
  }
}

function readClientManifest(file) {
  if (!existsSync(file)) fail(`${file} not found; run next build first`);
  const sandbox = {};
  try {
    vm.runInNewContext(readFileSync(file, "utf8"), sandbox, { filename: file, timeout: 5000 });
  } catch (error) {
    return fail(`${file} cannot be evaluated (${error.message})`);
  }
  const manifest = sandbox.__RSC_MANIFEST;
  const keys = manifest && typeof manifest === "object" ? Object.keys(manifest) : [];
  const entry = keys.length === 1 ? manifest[keys[0]] : undefined;
  if (!entry || typeof entry.entryJSFiles !== "object" || entry.entryJSFiles === null) {
    return fail(`${file} has no usable entryJSFiles`);
  }
  return entry;
}

function gzipSize(relativeFile) {
  const file = join(nextDir, relativeFile.replace(/^\/?(_next\/)?/, ""));
  if (!existsSync(file)) fail(`chunk ${relativeFile} listed in a manifest is missing at ${file}`);
  return gzipSync(readFileSync(file)).length;
}

const buildManifest = readJson(join(nextDir, "build-manifest.json"), "build-manifest.json");
if (!Array.isArray(buildManifest.rootMainFiles) || buildManifest.rootMainFiles.length === 0) {
  fail("build-manifest.json has no rootMainFiles");
}

function measure(route) {
  const pagePath = join(appDir, ROUTES[route]);
  const entry = readClientManifest(`${pagePath}_client-reference-manifest.js`);

  const eagerFiles = new Set(buildManifest.rootMainFiles);
  for (const list of Object.values(entry.entryJSFiles)) {
    if (!Array.isArray(list)) fail(`${route}: an entryJSFiles value is not a list`);
    for (const file of list) eagerFiles.add(file);
  }

  const lazyFiles = new Set();
  const loadablePath = join(pagePath, "react-loadable-manifest.json");
  if (existsSync(loadablePath)) {
    const loadable = readJson(loadablePath, `${route} react-loadable-manifest.json`);
    for (const item of Object.values(loadable)) {
      if (!item || !Array.isArray(item.files)) fail(`${route}: react-loadable-manifest.json entry has no files list`);
      for (const file of item.files) lazyFiles.add(file);
    }
  }

  const sum = (files) => [...files].reduce((total, file) => total + gzipSize(file), 0);
  return { eager: sum(eagerFiles), lazy: sum(lazyFiles), lazyFiles: [...lazyFiles] };
}

const baseline = readJson(baselinePath, "motion-budget-baseline.json");
const measured = Object.fromEntries(Object.keys(ROUTES).map((route) => [route, measure(route)]));

// --record-before-loaders app|auth: store the current eager bytes as the loader baseline and stop.
const flag = process.argv.indexOf("--record-before-loaders");
if (flag !== -1) {
  const group = process.argv[flag + 1];
  if (!GROUPS[group]) fail(`--record-before-loaders expects "app" or "auth", got "${group ?? ""}"`);
  baseline.beforeLoaders ??= {};
  for (const route of GROUPS[group]) {
    baseline.beforeLoaders[route] = measured[route].eager;
    console.log(`beforeLoaders ${route}: ${measured[route].eager} B eager`);
  }
  writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`MOTION-BUDGET RECORDED ${group} beforeLoaders in motion-budget-baseline.json`);
  process.exit(0);
}

const problems = [];
const pre = baseline.preGap ?? {};
for (const [route, { eager, lazy }] of Object.entries(measured)) {
  const preEager = pre.eager?.[route];
  const preLazy = pre.lazy?.[route] ?? 0;
  const before = baseline.beforeLoaders?.[route];
  console.log(
    `${route}: eager ${eager} B (pre-gap ${preEager ?? "n/a"}${before === undefined ? "" : `, before loaders ${before}`}), lazy ${lazy} B (pre-gap ${preLazy})`,
  );
}

if (measured.landing.lazy > LANDING_LAZY_MAX) {
  problems.push(`landing lazy chunks are ${measured.landing.lazy} B gzip, over the ${LANDING_LAZY_MAX} B (64 KB) budget`);
}
for (const route of LAZY_BUDGETED) {
  const { lazy, lazyFiles } = measured[route];
  if (lazy > APP_AUTH_LAZY_MAX) {
    problems.push(`${route} lazy chunks are ${lazy} B gzip, over the ${APP_AUTH_LAZY_MAX} B (45 KB) budget`);
  }
  for (const file of lazyFiles) {
    const source = readFileSync(join(nextDir, file.replace(/^\/?(_next\/)?/, "")), "utf8");
    if (source.includes(SCROLLTRIGGER_MARKER)) {
      problems.push(`${route} lazily loads ${file}, which contains the ScrollTrigger plugin (app and auth pages use core GSAP only)`);
    }
    if (source.includes(SPLITTEXT_MARKER)) {
      problems.push(`${route} lazily loads ${file}, which contains the SplitText plugin (app and auth pages use core GSAP only)`);
    }
  }
}
for (const [route, before] of Object.entries(baseline.beforeLoaders ?? {})) {
  if (!measured[route]) {
    problems.push(`beforeLoaders names unknown route ${route}`);
    continue;
  }
  const limit = before + EAGER_DELTA_MAX;
  if (measured[route].eager > limit) {
    problems.push(`${route} eager JS is ${measured[route].eager} B gzip, over ${limit} B (before loaders ${before} B + 2 KB)`);
  }
}

if (problems.length > 0) fail(problems.join("; "));
console.log("MOTION-BUDGET PASS");
