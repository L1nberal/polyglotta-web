// Pure helpers for scripts/measure-landing.mjs (G-06-4, PUB-01, PUB-02, D-15). No imports, no I/O, so the
// vitest suite in tests/perf-metrics.test.ts can exercise every number the measurement tool reports.
//
// Everything here is a LAB PROXY, not Lighthouse itself. estimatePerformanceScore applies Lighthouse's
// published mobile log-normal curves to the metrics the DevTools-protocol harness measures and says so:
// it is labelled "estimate", and Speed Index (weight 0.10) is excluded and the other weights renormalized.

/**
 * Lighthouse's devtools-throttling equivalents of its mobile Slow 4G preset, plus the Moto G Power
 * viewport. Recorded in every result file so a later plan can see exactly what it was compared under.
 */
export const MOBILE_PROFILE = {
  name: "mobile",
  width: 412,
  height: 823,
  deviceScaleFactor: 1.75,
  mobile: true,
  touch: true,
  cpuSlowdown: 4,
  latencyMs: 562.5,
  downloadBytesPerSecond: 188744,
  uploadBytesPerSecond: 86400,
  cacheDisabled: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36",
};

/** Desktop scroll-smoothness profile: no network throttling, mild CPU slowdown, scripted scroll. */
export const DESKTOP_SCROLL_PROFILE = {
  name: "desktop-scroll",
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
  touch: false,
  cpuSlowdown: 2,
  latencyMs: 0,
  downloadBytesPerSecond: -1,
  uploadBytesPerSecond: -1,
  cacheDisabled: true,
  scrollSpeedPxPerSecond: 1000,
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
};

/**
 * Lighthouse 10+ mobile scoring curves (p10 = value that scores 0.90, median = value that scores 0.50)
 * and weights. Speed Index (weight 0.10) is not measured; the remaining weights are divided by 0.90.
 * Source: the plan's assumptions (06-48-PLAN.md), taken from Lighthouse's published performance-scoring
 * documentation; not re-verified against the live page.
 * @type {Record<"fcp"|"lcp"|"tbt"|"cls", { p10: number, median: number, weight: number }>}
 */
export const SCORING = {
  fcp: { p10: 1800, median: 3000, weight: 0.1 },
  lcp: { p10: 2500, median: 4000, weight: 0.25 },
  tbt: { p10: 200, median: 600, weight: 0.3 },
  cls: { p10: 0.1, median: 0.25, weight: 0.25 },
};

/**
 * Median of a list of numbers; null for an empty list.
 * @param {number[]} values
 * @returns {number | null}
 */
export function median(values) {
  const sorted = values.filter((value) => typeof value === "number" && !Number.isNaN(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Total Blocking Time over [fcpMs, endMs]: for each long task, the part inside the window beyond the
 * first 50 ms. A task that starts before FCP counts only from FCP.
 * @param {{ start: number, duration: number }[]} longTasks start and duration in ms on the page's clock
 * @param {number} fcpMs
 * @param {number} endMs end of the measurement window
 * @returns {number}
 */
export function totalBlockingTime(longTasks, fcpMs, endMs) {
  let total = 0;
  for (const task of longTasks) {
    const from = Math.max(task.start, fcpMs);
    const to = Math.min(task.start + task.duration, endMs);
    const inWindow = to - from;
    if (inWindow > 50) total += inWindow - 50;
  }
  return total;
}

/**
 * Complementary error function, Abramowitz and Stegun 7.1.26 (absolute error below 1.5e-7). The
 * formula is defined for x >= 0; negative arguments use erfc(-x) = 2 - erfc(x).
 * @param {number} x
 * @returns {number}
 */
export function erfc(x) {
  if (x < 0) return 2 - erfc(-x);
  const t = 1 / (1 + 0.3275911 * x);
  const polynomial = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return polynomial * Math.exp(-x * x);
}

// Constant that maps the p10 point of the curve to a score of 0.90 (Lighthouse's own constant).
const P10_SHAPE = 0.9061938;

/**
 * Lighthouse-style log-normal score in [0, 1]: 0.5 * erfc((ln value - ln median) * 0.9061938 /
 * (ln median - ln p10)). A value of zero or less scores 1.
 * @param {number} value
 * @param {{ p10: number, median: number }} curve
 * @returns {number}
 */
export function logNormalScore(value, { p10, median: curveMedian }) {
  if (!(value > 0)) return 1;
  const scaled = ((Math.log(value) - Math.log(curveMedian)) * P10_SHAPE) / (Math.log(curveMedian) - Math.log(p10));
  return 0.5 * erfc(scaled);
}

/**
 * Lighthouse-style performance score from FCP, LCP, TBT and CLS. Speed Index is not measured, so its
 * weight is dropped and the rest are renormalized. Always labelled "estimate": the DevTools path is not
 * Lighthouse and must never be presented as a Lighthouse score (PUB-02 prohibition).
 * @param {{ fcpMs: number, lcpMs: number, tbtMs: number, cls: number }} metrics
 * @returns {{ score: number, label: "estimate", excluded: string[] }}
 */
export function estimatePerformanceScore({ fcpMs, lcpMs, tbtMs, cls }) {
  const values = { fcp: fcpMs, lcp: lcpMs, tbt: tbtMs, cls };
  let weighted = 0;
  let weights = 0;
  for (const [key, curve] of Object.entries(SCORING)) {
    weighted += curve.weight * logNormalScore(values[/** @type {keyof typeof values} */ (key)], curve);
    weights += curve.weight;
  }
  return { score: Math.round((weighted / weights) * 100), label: "estimate", excluded: ["speed-index"] };
}

/**
 * Nearest-rank percentile; null for an empty list.
 * @param {number[]} values
 * @param {number} p 0..100
 * @returns {number | null}
 */
export function percentile(values, p) {
  const sorted = values.filter((value) => typeof value === "number" && !Number.isNaN(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1];
}

const maxOf = (values) => {
  const list = values.filter((value) => typeof value === "number" && !Number.isNaN(value));
  return list.length === 0 ? null : Math.max(...list);
};

/**
 * Collapse the runs of each path into the summary object later plans read (the --out `summary` shape).
 * Medians for the timing metrics, the worst run for cls and scroll, the union of SEO and axe findings.
 * Missing measurements stay null; nothing is invented.
 * @param {Record<string, any>[]} runs one entry per path and run, as written under `runs` in the --out JSON
 * @returns {Record<string, any>}
 */
export function summarize(runs) {
  /** @type {Record<string, Record<string, any>[]>} */
  const byPath = {};
  for (const entry of runs) (byPath[entry.path] ??= []).push(entry);

  /** @type {Record<string, any>} */
  const summary = {};
  for (const [path, group] of Object.entries(byPath)) {
    const lcpMedian = median(group.map((entry) => entry.lcpMs));
    const nearest = [...group]
      .filter((entry) => typeof entry.lcpMs === "number")
      .sort((a, b) => Math.abs(a.lcpMs - lcpMedian) - Math.abs(b.lcpMs - lcpMedian))[0];
    const seoRuns = group.map((entry) => entry.seo).filter(Boolean);
    const seoFailures = new Map();
    for (const seo of seoRuns) for (const failure of seo.failures ?? []) if (!seoFailures.has(failure.id)) seoFailures.set(failure.id, failure);
    const a11yRuns = group.map((entry) => entry.a11y).filter(Boolean);
    const a11yViolations = new Map();
    for (const a11y of a11yRuns) for (const violation of a11y.violations ?? []) if (!a11yViolations.has(violation.id)) a11yViolations.set(violation.id, violation);
    const scrollRuns = group.map((entry) => entry.scroll).filter(Boolean);
    const lighthouseRuns = group.map((entry) => entry.lighthouse).filter(Boolean);
    const loafRuns = group.map((entry) => entry.loaf).filter(Boolean);

    summary[path] = {
      runs: group.length,
      fcpMs: median(group.map((entry) => entry.fcpMs)),
      lcpMs: lcpMedian,
      cls: median(group.map((entry) => entry.cls)),
      clsMax: maxOf(group.map((entry) => entry.cls)),
      tbtMs: median(group.map((entry) => entry.tbtMs)),
      interactionMaxMs: median(group.map((entry) => entry.interaction?.maxMs)),
      estimatedScore: median(group.map((entry) => entry.estimatedScore?.score)),
      seo:
        seoRuns.length === 0
          ? null
          : {
              passed: Math.min(...seoRuns.map((seo) => seo.passed)),
              total: Math.max(...seoRuns.map((seo) => seo.total)),
              failures: [...seoFailures.values()],
            },
      a11y:
        a11yRuns.length === 0
          ? null
          : a11yRuns.some((a11y) => a11y.available)
            ? { available: true, violations: [...a11yViolations.values()] }
            : { available: false, reason: a11yRuns[0].reason ?? "axe-core unavailable", violations: [] },
      clientMessages: group.find((entry) => entry.clientMessages)?.clientMessages ?? null,
      loaf:
        loafRuns.length === 0
          ? null
          : {
              landingMotionShare: median(loafRuns.map((loaf) => loaf.landingMotionShare)),
              maxMs: maxOf(loafRuns.map((loaf) => loaf.maxMs)),
              topScripts: loafRuns[0].topScripts ?? [],
            },
      lcpElement: nearest?.lcpElement ?? null,
      scripts: nearest?.scripts ?? group.find((entry) => entry.scripts)?.scripts ?? null,
      scroll:
        scrollRuns.length === 0
          ? null
          : {
              frames: Math.min(...scrollRuns.map((scroll) => scroll.frames)),
              p50Ms: median(scrollRuns.map((scroll) => scroll.p50Ms)),
              p95Ms: maxOf(scrollRuns.map((scroll) => scroll.p95Ms)),
              slowFrameShare: maxOf(scrollRuns.map((scroll) => scroll.slowFrameShare)),
              maxLoafMs: maxOf(scrollRuns.map((scroll) => scroll.maxLoafMs)),
              layoutShift: maxOf(scrollRuns.map((scroll) => scroll.layoutShift)),
            },
      lighthouse:
        lighthouseRuns.length === 0
          ? undefined
          : {
              performance: median(lighthouseRuns.map((lighthouse) => lighthouse.performance)),
              seo: median(lighthouseRuns.map((lighthouse) => lighthouse.seo)),
              accessibility: median(lighthouseRuns.map((lighthouse) => lighthouse.accessibility)),
            },
    };
  }
  return summary;
}

/**
 * The lever catalog from 06-48-PLAN.md. Implemented only in plan 06-52 and only if chosen in 06-51; here
 * each lever is just its trigger, so every plan decides with the same thresholds.
 */
export const LEVERS = [
  {
    id: "PERF-L1",
    name: "client catalog scope",
    threshold: "clientMessages.present and gzipBytes >= 4096",
    visibleChange: "none",
  },
  {
    id: "PERF-L2",
    name: "idle-start landing motion",
    threshold: "median tbtMs > 200 and loaf.landingMotionShare >= 0.4 on any locale",
    visibleChange:
      "yes: the hero entrance, marquee and demo start later; on slow phones the 4 s late-hop rule may skip the letter bounce",
  },
  {
    id: "PERF-L3",
    name: "late LCP",
    threshold: "median lcpMs > 2500 on any locale",
    visibleChange: "depends on the LCP element; any change to the first-paint look is visible",
  },
  {
    id: "PERF-L4",
    name: "layout shift",
    threshold: "median cls > 0.05 or any run cls > 0.1 on any locale, or desktop scroll layoutShift > 0.05",
    visibleChange: "none intended (final sizes reserved)",
  },
  {
    id: "PERF-L5",
    name: "scroll smoothness",
    threshold: "desktop scroll slowFrameShare > 0.05 or maxLoafMs > 100",
    visibleChange: "minor: scrubbed motion may trail the scroll by up to 0.5 s",
  },
  {
    id: "PERF-L6",
    name: "interaction latency",
    threshold: "median interaction.maxMs > 200",
    visibleChange: "none",
  },
  {
    id: "D15-SEO",
    name: "SEO checklist",
    threshold: "any SEO checklist item fails, or Lighthouse SEO < 100 when Lighthouse ran",
    visibleChange: "depends on the failing audit",
  },
  {
    id: "D15-A11Y",
    name: "accessibility",
    threshold: "any serious or critical axe violation, or Lighthouse accessibility < 90 when Lighthouse ran",
    visibleChange: "depends on the violation (a contrast fix changes a colour)",
  },
];

// A path like /en, /vi, /zh is a landing page; deeper paths are other surfaces.
const isLandingPath = (path) => /^\/[a-z]{2}\/?$/.test(path);

/**
 * Evaluate the lever catalog against a summary (the object returned by summarize). A lever whose inputs
 * were not measured is not triggered and reports measured: null. Results keep the LEVERS order.
 * @param {Record<string, any>} summary
 * @returns {{ id: string, triggered: boolean, measured: number | string | null, threshold: string, visibleChange: string }[]}
 */
export function evaluateLevers(summary) {
  const all = Object.entries(summary);
  const landing = all.filter(([path]) => isLandingPath(path));
  const locales = landing.length > 0 ? landing : all;
  const worst = (entries, pick) => maxOf(entries.map(([, entry]) => pick(entry)));
  const label = (found) => (found === null ? null : `${found.value} (${found.path})`);
  // The entry with the largest numeric value of `pick`, with its path; null when nothing was measured.
  const argmax = (entries, pick) => {
    let best = null;
    for (const [path, entry] of entries) {
      const value = pick(entry);
      if (typeof value === "number" && (best === null || value > best.value)) best = { path, value };
    }
    return best;
  };

  /** @type {Record<string, { triggered: boolean, measured: number | string | null }>} */
  const outcome = {};

  // PERF-L1
  const l1 = argmax(
    locales.filter(([, entry]) => entry.clientMessages?.present),
    (entry) => entry.clientMessages.gzipBytes,
  );
  outcome["PERF-L1"] = { triggered: l1 !== null && l1.value >= 4096, measured: label(l1) };

  // PERF-L2: both conditions on the same locale
  const l2Hit = locales.some(([, entry]) => entry.tbtMs > 200 && entry.loaf?.landingMotionShare >= 0.4);
  const l2Worst = argmax(locales, (entry) => entry.tbtMs);
  const l2Share = l2Worst ? locales.find(([path]) => path === l2Worst.path)?.[1].loaf?.landingMotionShare : undefined;
  outcome["PERF-L2"] = {
    triggered: l2Hit,
    measured: l2Worst ? `tbtMs=${l2Worst.value} landingMotionShare=${l2Share ?? "n/a"} (${l2Worst.path})` : null,
  };

  // PERF-L3
  const l3 = argmax(locales, (entry) => entry.lcpMs);
  outcome["PERF-L3"] = { triggered: l3 !== null && l3.value > 2500, measured: label(l3) };

  // PERF-L4
  const clsMedian = argmax(locales, (entry) => entry.cls);
  const clsRun = argmax(locales, (entry) => entry.clsMax);
  const scrollShift = worst(all, (entry) => entry.scroll?.layoutShift);
  const l4Parts = [
    clsMedian ? `median=${clsMedian.value} (${clsMedian.path})` : null,
    clsRun ? `maxRun=${clsRun.value}` : null,
    scrollShift !== null ? `scroll=${scrollShift}` : null,
  ].filter(Boolean);
  outcome["PERF-L4"] = {
    triggered:
      (clsMedian !== null && clsMedian.value > 0.05) ||
      (clsRun !== null && clsRun.value > 0.1) ||
      (scrollShift !== null && scrollShift > 0.05),
    measured: l4Parts.length === 0 ? null : l4Parts.join(" "),
  };

  // PERF-L5
  const slow = worst(all, (entry) => entry.scroll?.slowFrameShare);
  const loaf = worst(all, (entry) => entry.scroll?.maxLoafMs);
  outcome["PERF-L5"] = {
    triggered: (slow !== null && slow > 0.05) || (loaf !== null && loaf > 100),
    measured: slow === null && loaf === null ? null : `slowFrameShare=${slow} maxLoafMs=${loaf}`,
  };

  // PERF-L6
  const l6 = argmax(locales, (entry) => entry.interactionMaxMs);
  outcome["PERF-L6"] = { triggered: l6 !== null && l6.value > 200, measured: label(l6) };

  // D15-SEO
  const seoEntries = all.filter(([, entry]) => entry.seo);
  const seoFailed = seoEntries.flatMap(([path, entry]) => (entry.seo.failures ?? []).map((failure) => `${path}:${failure.id}`));
  const lighthouseSeo = all.map(([, entry]) => entry.lighthouse?.seo).filter((value) => typeof value === "number");
  const lowSeo = lighthouseSeo.length > 0 && Math.min(...lighthouseSeo) < 100;
  outcome["D15-SEO"] = {
    triggered: seoFailed.length > 0 || lowSeo,
    measured:
      seoEntries.length === 0 && lighthouseSeo.length === 0
        ? null
        : `failures=${seoFailed.length === 0 ? "none" : seoFailed.join(",")}${lighthouseSeo.length > 0 ? ` lighthouseSeo=${Math.min(...lighthouseSeo)}` : ""}`,
  };

  // D15-A11Y
  const a11yEntries = all.filter(([, entry]) => entry.a11y?.available);
  const severe = a11yEntries.flatMap(([path, entry]) =>
    (entry.a11y.violations ?? [])
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => `${path}:${violation.id}`),
  );
  const lighthouseA11y = all.map(([, entry]) => entry.lighthouse?.accessibility).filter((value) => typeof value === "number");
  const lowA11y = lighthouseA11y.length > 0 && Math.min(...lighthouseA11y) < 90;
  outcome["D15-A11Y"] = {
    triggered: severe.length > 0 || lowA11y,
    measured:
      a11yEntries.length === 0 && lighthouseA11y.length === 0
        ? null
        : `serious-or-critical=${severe.length === 0 ? "none" : severe.join(",")}${lighthouseA11y.length > 0 ? ` lighthouseAccessibility=${Math.min(...lighthouseA11y)}` : ""}`,
  };

  return LEVERS.map((lever) => ({
    id: lever.id,
    triggered: outcome[lever.id].triggered,
    measured: outcome[lever.id].measured,
    threshold: lever.threshold,
    visibleChange: lever.visibleChange,
  }));
}

/**
 * Markdown for pasting into 06-PERF-BASELINE.md: the per-path median table and the lever table. Every
 * number is a lab proxy; the score column is an estimate, never a Lighthouse score.
 * @param {Record<string, any>} summary
 * @param {{ id: string, triggered: boolean, measured: unknown, threshold: string, visibleChange: string }[]} levers
 * @returns {string}
 */
export function markdownReport(summary, levers) {
  const cell = (value) => (value === null || value === undefined ? "n/a" : String(value));
  const lines = [
    "| Path | FCP ms | LCP ms | CLS (max) | TBT ms | Interaction ms | Score (estimate) | Eager JS B |",
    "|------|--------|--------|-----------|--------|----------------|------------------|------------|",
  ];
  for (const [path, entry] of Object.entries(summary)) {
    lines.push(
      `| ${path} | ${cell(entry.fcpMs)} | ${cell(entry.lcpMs)} | ${cell(entry.cls)} (${cell(entry.clsMax)}) | ${cell(entry.tbtMs)} | ${cell(entry.interactionMaxMs)} | ${cell(entry.estimatedScore)} | ${cell(entry.scripts?.eager?.transferBytes)} |`,
    );
  }
  lines.push("", "| Lever | Triggered | Measured | Threshold | Visible change |", "|-------|-----------|----------|-----------|----------------|");
  for (const lever of levers) {
    lines.push(
      `| ${lever.id} | ${lever.triggered ? "TRIGGERED" : "not-triggered"} | ${cell(lever.measured)} | ${lever.threshold} | ${lever.visibleChange} |`,
    );
  }
  return lines.join("\n");
}
