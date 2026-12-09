#!/usr/bin/env node
// Post-build font check (D-23, D-15, T-06-64). No dependencies; paths are resolved from this
// script's location so it runs from any working directory.
//
//   1. each prerendered locale page (vi, en, zh) preloads at least one font,
//   2. the fonts a page preloads weigh at most 80 KB in total (UI-SPEC performance guardrail), and
//   3. no built HTML or CSS names a Google font host: fonts are self-hosted through next/font/local,
//      so a visitor's browser never contacts fonts.googleapis.com or fonts.gstatic.com.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const nextDir = join(webRoot, ".next");
const appDir = join(nextDir, "server", "app");
const staticDir = join(nextDir, "static");
const mediaDir = join(staticDir, "media");

const LOCALES = ["vi", "en", "zh"];
const FONT_BUDGET_BYTES = 81_920; // 80 KB
const GOOGLE_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

function fail(message) {
  console.error(`FONT-CHECK FAIL: ${message}`);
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

/** Attributes of one tag, in any order, quoted or bare. */
function attributes(tag) {
  const attrs = {};
  for (const match of tag.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}

/** href values of every <link rel="preload" as="font"> in the HTML. */
function preloadedFonts(html) {
  const hrefs = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attributes(tag);
    if (attrs.rel?.toLowerCase() === "preload" && attrs.as?.toLowerCase() === "font" && attrs.href) {
      hrefs.push(attrs.href);
    }
  }
  return hrefs;
}

if (!existsSync(appDir)) fail(`${appDir} not found; run next build first`);
if (!existsSync(staticDir)) fail(`${staticDir} not found; run next build first`);

const uniqueFiles = new Set();
let largestPage = 0;

for (const locale of LOCALES) {
  const file = join(appDir, `${locale}.html`);
  if (!existsSync(file)) fail(`${file} not found; expected a prerendered page`);
  const html = readFileSync(file, "utf8");

  const hrefs = [...new Set(preloadedFonts(html))];
  if (hrefs.length === 0) fail(`${locale}.html preloads no font (expected link rel=preload as=font)`);

  let pageBytes = 0;
  for (const href of hrefs) {
    const path = join(mediaDir, basename(href.split("?")[0]));
    if (!existsSync(path)) fail(`${locale}.html preloads ${href}, which is not under .next/static/media`);
    pageBytes += statSync(path).size;
    uniqueFiles.add(basename(path));
  }
  if (pageBytes > FONT_BUDGET_BYTES) {
    fail(`${locale}.html preloads ${pageBytes} B of fonts, over the ${FONT_BUDGET_BYTES} B (80 KB) budget`);
  }
  largestPage = Math.max(largestPage, pageBytes);
}

const scanned = [
  ...walk(appDir, (name) => name.endsWith(".html")),
  ...walk(staticDir, (name) => name.endsWith(".css")),
];
for (const file of scanned) {
  const source = readFileSync(file, "utf8");
  for (const host of GOOGLE_HOSTS) {
    if (source.includes(host)) fail(`${relative(nextDir, file)} references ${host}`);
  }
}

console.log(`FONT-CHECK PASS ${uniqueFiles.size} file(s) ${largestPage} B`);
