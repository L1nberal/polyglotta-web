#!/usr/bin/env node
// Post-build GSAP lazy-load check (D-25, D-15, T-06-16, T-06-30). No dependencies; paths are
// resolved from this script's location so it runs from any working directory.
//
// GSAP may be used on any page, but only behind a lazy root, so it must never be eager JS:
//   1. GSAP chunks are the built chunks containing the ScrollTrigger plugin marker, the GSAP
//      core marker (`_gsap`, a core property; core can sit in a chunk without "ScrollTrigger") or
//      the SplitText plugin marker (`reduceWhiteSpace`, a SplitText config property that is in no
//      other GSAP file; SplitText sits in its own chunk with neither of the other two words).
//      At least one must exist, otherwise GSAP was never bundled and the check proves nothing.
//   2. No prerendered .html under .next/server/app may name a GSAP chunk.
//   3. No app-router route may list a GSAP chunk among its eagerly loaded chunks: the build
//      manifest's rootMainFiles, the route's entryJSFiles and the chunks of the route's client
//      modules, all read from page_client-reference-manifest.js. next/dynamic chunks appear only
//      in the route's react-loadable-manifest.json, which is deliberately not read here.
//   4. A missing or unparsable manifest is a failure, never a pass.
//
// Known gap (review WR-05): this script is not wired into package.json; every later plan's
// verify and the 06-27 gate run it after `next build`.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const nextDir = join(webRoot, ".next");
const chunksDir = join(nextDir, "static", "chunks");
const appDir = join(nextDir, "server", "app");

/**
 * Content markers of GSAP chunks: ScrollTrigger plugin, GSAP core and the SplitText plugin
 * (G-06-3 M5). `reduceWhiteSpace` is a SplitText option key, so it survives minification; it is
 * absent from gsap-core.js and ScrollTrigger.js and found only in the built SplitText chunk.
 */
const GSAP_MARKERS = ["ScrollTrigger", "_gsap", "reduceWhiteSpace"];

/** Routes that must have a client-reference manifest (page paths relative to .next/server/app). */
const REQUIRED_ROUTES = [
  "[locale]/(public)/page", // landing
  "[locale]/(public)/privacy/page",
  "[locale]/(public)/terms/page",
  "[locale]/(auth)/sign-in/page",
  "[locale]/(auth)/signup/page",
  "[locale]/(auth)/onboarding/page",
  "[locale]/(app)/analyze/page",
  "[locale]/(app)/collections/page",
  "[locale]/(app)/collections/[collectionId]/page",
  "[locale]/(app)/collections/[collectionId]/study/page",
  "[locale]/(app)/saved/page",
];

function fail(message) {
  console.error(`GSAP-ISOLATION FAIL: ${message}`);
  process.exit(1);
}

function walk(dir, predicate) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...walk(path, predicate));
    else if (predicate(name)) found.push(path);
  }
  return found;
}

function readJson(file, what) {
  if (!existsSync(file)) fail(`${what} not found at ${file}; run next build first`);
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    return fail(`${what} is not valid JSON (${error.message})`);
  }
}

/** Evaluate a page_client-reference-manifest.js in a sandbox and return its single manifest entry. */
function readClientManifest(file) {
  const sandbox = {};
  try {
    vm.runInNewContext(readFileSync(file, "utf8"), sandbox, { filename: file, timeout: 5000 });
  } catch (error) {
    return fail(`${file} cannot be evaluated (${error.message})`);
  }
  const manifest = sandbox.__RSC_MANIFEST;
  const keys = manifest && typeof manifest === "object" ? Object.keys(manifest) : [];
  if (keys.length !== 1) return fail(`${file} does not define exactly one __RSC_MANIFEST entry`);
  const entry = manifest[keys[0]];
  if (!entry || typeof entry !== "object" || typeof entry.entryJSFiles !== "object" || entry.entryJSFiles === null) {
    return fail(`${file} has no entryJSFiles`);
  }
  return entry;
}

/** Eagerly loaded chunk basenames of one route. */
function eagerChunks(entry, rootMainFiles) {
  const eager = new Set(rootMainFiles.map((file) => basename(file)));
  for (const list of Object.values(entry.entryJSFiles)) {
    if (!Array.isArray(list)) fail("an entryJSFiles value is not a list");
    for (const file of list) eager.add(basename(file));
  }
  for (const mod of Object.values(entry.clientModules ?? {})) {
    for (const file of mod?.chunks ?? []) eager.add(basename(file));
  }
  return eager;
}

if (!existsSync(chunksDir)) fail(`${chunksDir} not found; run next build first`);
if (!existsSync(appDir)) fail(`${appDir} not found; run next build first`);

// 1. GSAP chunks, by content.
const gsapChunks = walk(chunksDir, (name) => name.endsWith(".js"))
  .filter((file) => {
    const source = readFileSync(file, "utf8");
    return GSAP_MARKERS.some((marker) => source.includes(marker));
  })
  .map((file) => basename(file));
if (gsapChunks.length === 0) fail(`no built chunk contains ${GSAP_MARKERS.join(" or ")} (GSAP was never bundled)`);

// 2. Prerendered HTML anywhere under .next/server/app.
const htmlFiles = walk(appDir, (name) => name.endsWith(".html"));
if (htmlFiles.length === 0) fail(`no prerendered .html found under ${appDir}`);
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  for (const chunk of gsapChunks) {
    if (html.includes(chunk)) fail(`${relative(appDir, file)} references GSAP chunk ${chunk}`);
  }
}

// 3. Per-route eager chunks.
const buildManifest = readJson(join(nextDir, "build-manifest.json"), "build-manifest.json");
if (!Array.isArray(buildManifest.rootMainFiles) || buildManifest.rootMainFiles.length === 0) {
  fail("build-manifest.json has no rootMainFiles");
}
for (const chunk of buildManifest.rootMainFiles.map((file) => basename(file))) {
  if (gsapChunks.includes(chunk)) fail(`rootMainFiles (every route's first load) lists GSAP chunk ${chunk}`);
}

const manifestFiles = walk(appDir, (name) => name === "page_client-reference-manifest.js");
const manifestRoutes = new Set(
  manifestFiles.map((file) => relative(appDir, file).split(sep).join("/").replace(/_client-reference-manifest\.js$/, "")),
);
for (const route of REQUIRED_ROUTES) {
  if (!manifestRoutes.has(route)) fail(`no page_client-reference-manifest.js for required route ${route}`);
}

for (const file of manifestFiles) {
  const route = relative(appDir, file).split(sep).join("/").replace(/_client-reference-manifest\.js$/, "");
  const eager = eagerChunks(readClientManifest(file), buildManifest.rootMainFiles);
  for (const chunk of gsapChunks) {
    if (eager.has(chunk)) fail(`route ${route} loads GSAP chunk ${chunk} eagerly`);
  }
}

console.log(`GSAP-ISOLATION PASS ${gsapChunks.length} chunk(s), ${manifestFiles.length} route(s)`);
