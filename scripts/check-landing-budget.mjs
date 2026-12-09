#!/usr/bin/env node
// Post-build landing HTML budget (D-15, D-23, T-06-36). No dependencies; paths are resolved from
// this script's location so it runs from any working directory.
//
// UI-SPEC "Performance guardrails": the illustrations may add at most 30 KB gzip to the landing
// HTML. App Router HTML repeats server-rendered markup in the RSC payload, so counting only
// literal <svg> markup would undercount. The gate is therefore the growth of the whole
// prerendered page, gzipped, over its pre-refresh size (a conservative bound: it also counts
// non-illustration markup). The inline <svg> gzip size is printed for the record.
//
// Baselines: the pre-refresh build (apps/web/.next of 2026-12-01 18:45), measured with
// zlib.gzipSync at the default level, the same way this script measures.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const appDir = join(webRoot, ".next", "server", "app");

const GROWTH_MAX = 30_720; // 30 KB
const BASELINE_GZIP_BYTES = { vi: 15_251, en: 14_638, zh: 15_576 };

let failed = false;

for (const [locale, baseline] of Object.entries(BASELINE_GZIP_BYTES)) {
  const path = join(appDir, `${locale}.html`);
  if (!existsSync(path)) {
    console.error(`LANDING-BUDGET FAIL: ${path} is missing (run next build first)`);
    failed = true;
    continue;
  }
  const html = readFileSync(path, "utf8");
  const pageGzip = gzipSync(html).length;
  const svgs = [...html.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)].map((match) => match[0]);
  const svgGzip = svgs.length > 0 ? gzipSync(svgs.join("")).length : 0;
  const limit = baseline + GROWTH_MAX;
  const growth = pageGzip - baseline;
  const verdict = pageGzip <= limit ? "ok" : "OVER";
  console.log(
    `LANDING-BUDGET ${locale}: page gzip ${pageGzip} B (baseline ${baseline}, growth ${growth}, limit ${limit}) ${verdict}; inline svg ${svgs.length} elements, ${svgGzip} B gzip`,
  );
  if (pageGzip > limit) {
    console.error(
      `LANDING-BUDGET FAIL: ${locale}.html is ${pageGzip} B gzip, more than ${GROWTH_MAX} B above its pre-refresh ${baseline} B`,
    );
    failed = true;
  }
}

if (failed) process.exit(1);
console.log("LANDING-BUDGET PASS");
