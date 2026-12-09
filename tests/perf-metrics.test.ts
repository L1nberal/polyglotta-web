import { describe, expect, it } from "vitest";
import {
  LEVERS,
  MOBILE_PROFILE,
  SCORING,
  estimatePerformanceScore,
  evaluateLevers,
  logNormalScore,
  markdownReport,
  median,
  percentile,
  summarize,
  totalBlockingTime,
} from "../scripts/perf-metrics.mjs";

describe("median", () => {
  it("returns the middle value of an odd-length list", () => {
    expect(median([3, 1, 2])).toBe(2);
  });

  it("returns the mean of the two middle values of an even-length list", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("returns null for an empty list", () => {
    expect(median([])).toBeNull();
  });
});

describe("totalBlockingTime", () => {
  it("counts only the part of each task after FCP that exceeds 50 ms", () => {
    const tasks = [
      { start: 100, duration: 120 }, // ends at 220, before FCP at 500
      { start: 900, duration: 40 }, // under 50 ms, blocks nothing
      { start: 1000, duration: 300 }, // blocks 250 ms
    ];
    expect(totalBlockingTime(tasks, 500, 5000)).toBe(250);
  });

  it("counts a task that straddles FCP only for its part after FCP", () => {
    // starts at 400, FCP 500, ends 600: 100 ms after FCP, 50 ms of it blocking
    expect(totalBlockingTime([{ start: 400, duration: 200 }], 500, 5000)).toBe(50);
  });

  it("ignores time after the end of the measurement window", () => {
    // window ends at 1100: only 100 ms of the 300 ms task falls inside, 50 ms of it blocking
    expect(totalBlockingTime([{ start: 1000, duration: 300 }], 500, 1100)).toBe(50);
  });
});

describe("logNormalScore", () => {
  it("scores the p10 value at 0.90 and the median value at 0.50 for every curve", () => {
    for (const curve of Object.values(SCORING)) {
      expect(Math.abs(logNormalScore(curve.p10, curve) - 0.9)).toBeLessThan(0.005);
      expect(Math.abs(logNormalScore(curve.median, curve) - 0.5)).toBeLessThan(0.005);
    }
  });

  it("decreases monotonically as the value grows", () => {
    const curve = SCORING.lcp;
    let previous = Infinity;
    for (const value of [100, 500, 1000, 2500, 4000, 6000, 12000]) {
      const score = logNormalScore(value, curve);
      expect(score).toBeLessThan(previous);
      previous = score;
    }
  });

  it("scores a zero value at 1", () => {
    expect(logNormalScore(0, SCORING.tbt)).toBe(1);
  });
});

describe("estimatePerformanceScore", () => {
  it("is 90 within 1 when every metric sits at its p10 value", () => {
    const result = estimatePerformanceScore({ fcpMs: 1800, lcpMs: 2500, tbtMs: 200, cls: 0.1 });
    expect(Math.abs(result.score - 90)).toBeLessThanOrEqual(1);
    expect(Number.isInteger(result.score)).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("is labelled an estimate and names the excluded Speed Index", () => {
    const result = estimatePerformanceScore({ fcpMs: 1800, lcpMs: 2500, tbtMs: 200, cls: 0.1 });
    expect(result.label).toBe("estimate");
    expect(result.excluded).toEqual(["speed-index"]);
  });

  it("is 100 for a page with no cost at all", () => {
    expect(estimatePerformanceScore({ fcpMs: 0, lcpMs: 0, tbtMs: 0, cls: 0 }).score).toBe(100);
  });
});

describe("MOBILE_PROFILE", () => {
  it("records the Lighthouse devtools-throttling mobile values", () => {
    expect(MOBILE_PROFILE.width).toBe(412);
    expect(MOBILE_PROFILE.height).toBe(823);
    expect(MOBILE_PROFILE.deviceScaleFactor).toBe(1.75);
    expect(MOBILE_PROFILE.cpuSlowdown).toBe(4);
    expect(MOBILE_PROFILE.latencyMs).toBe(562.5);
    expect(MOBILE_PROFILE.downloadBytesPerSecond).toBe(188744);
    expect(MOBILE_PROFILE.uploadBytesPerSecond).toBe(86400);
  });
});

describe("percentile", () => {
  it("uses the nearest-rank method and returns null for an empty list", () => {
    expect(percentile([10, 20, 30, 40, 50], 50)).toBe(30);
    expect(percentile([10, 20, 30, 40, 50], 95)).toBe(50);
    expect(percentile([], 50)).toBeNull();
  });
});

const run = (overrides: Record<string, unknown> = {}) => ({
  path: "/en",
  run: 1,
  fcpMs: 1500,
  lcpMs: 2000,
  cls: 0.01,
  tbtMs: 100,
  interaction: { maxMs: 80 },
  estimatedScore: { score: 90, label: "estimate" },
  seo: { passed: 12, total: 12, failures: [] },
  a11y: { available: true, violations: [] },
  clientMessages: { present: true, rawBytes: 9000, gzipBytes: 3000 },
  loaf: { landingMotionShare: 0.2, maxMs: 80 },
  lcpElement: { tag: "p" },
  scripts: { eager: { transferBytes: 1000 } },
  ...overrides,
});

describe("summarize", () => {
  it("reports per-path medians, the worst cls and the merged SEO failures", () => {
    const summary = summarize([
      run({ run: 1, fcpMs: 1000, lcpMs: 3000, cls: 0.2, tbtMs: 300, interaction: { maxMs: 100 }, estimatedScore: { score: 70, label: "estimate" } }),
      run({ run: 2, fcpMs: 2000, lcpMs: 1000, cls: 0.01, tbtMs: 100, interaction: { maxMs: 300 }, estimatedScore: { score: 95, label: "estimate" } }),
      run({
        run: 3,
        fcpMs: 1500,
        lcpMs: 2000,
        cls: 0.02,
        tbtMs: 200,
        interaction: { maxMs: 200 },
        estimatedScore: { score: 90, label: "estimate" },
        seo: { passed: 11, total: 12, failures: [{ id: "title", detail: "empty" }] },
      }),
      run({ path: "/vi", lcpMs: 4000 }),
    ]) as Record<string, any>;
    expect(summary["/en"].fcpMs).toBe(1500);
    expect(summary["/en"].lcpMs).toBe(2000);
    expect(summary["/en"].cls).toBe(0.02);
    expect(summary["/en"].clsMax).toBe(0.2);
    expect(summary["/en"].tbtMs).toBe(200);
    expect(summary["/en"].interactionMaxMs).toBe(200);
    expect(summary["/en"].estimatedScore).toBe(90);
    expect(summary["/en"].seo.failures.map((failure: { id: string }) => failure.id)).toEqual(["title"]);
    expect(summary["/vi"].lcpMs).toBe(4000);
  });

  it("takes the worst scroll numbers across runs", () => {
    const summary = summarize([
      { path: "/en", run: 1, scroll: { frames: 600, p50Ms: 16.7, p95Ms: 20, slowFrameShare: 0.01, maxLoafMs: 60, layoutShift: 0 } },
      { path: "/en", run: 2, scroll: { frames: 590, p50Ms: 16.8, p95Ms: 40, slowFrameShare: 0.07, maxLoafMs: 120, layoutShift: 0.06 } },
    ]) as Record<string, any>;
    expect(summary["/en"].scroll.slowFrameShare).toBe(0.07);
    expect(summary["/en"].scroll.maxLoafMs).toBe(120);
    expect(summary["/en"].scroll.layoutShift).toBe(0.06);
  });
});

// A summary that sits just UNDER every lever threshold.
const justUnder = () => ({
  "/en": {
    fcpMs: 1500,
    lcpMs: 2500,
    cls: 0.05,
    clsMax: 0.1,
    tbtMs: 200,
    interactionMaxMs: 200,
    estimatedScore: 90,
    seo: { passed: 12, total: 12, failures: [] as { id: string }[] },
    a11y: { available: true, violations: [{ id: "region", impact: "moderate" }] },
    clientMessages: { present: true, rawBytes: 9000, gzipBytes: 4095 },
    loaf: { landingMotionShare: 0.39, maxMs: 90 },
    scroll: { layoutShift: 0.05, slowFrameShare: 0.05, maxLoafMs: 100 },
    lighthouse: undefined as undefined | { performance: number; seo: number; accessibility: number },
  },
});

const triggeredIds = (summary: unknown) =>
  (evaluateLevers(summary as never) as { id: string; triggered: boolean }[]).filter((lever) => lever.triggered).map((lever) => lever.id);

describe("LEVERS and evaluateLevers", () => {
  it("lists the eight levers", () => {
    expect(LEVERS.map((lever: { id: string }) => lever.id)).toEqual([
      "PERF-L1",
      "PERF-L2",
      "PERF-L3",
      "PERF-L4",
      "PERF-L5",
      "PERF-L6",
      "D15-SEO",
      "D15-A11Y",
    ]);
  });

  it("returns id, triggered, measured, threshold and visibleChange for every lever", () => {
    const results = evaluateLevers(justUnder() as never) as Record<string, unknown>[];
    expect(results).toHaveLength(8);
    for (const result of results) {
      expect(Object.keys(result)).toEqual(expect.arrayContaining(["id", "triggered", "measured", "threshold", "visibleChange"]));
      expect(typeof result.visibleChange).toBe("string");
    }
  });

  it("triggers nothing for a summary just under every threshold", () => {
    expect(triggeredIds(justUnder())).toEqual([]);
  });

  it("PERF-L1 triggers at 4096 gzip bytes of client catalog and not when the catalog is absent", () => {
    const over = justUnder();
    over["/en"].clientMessages.gzipBytes = 4096;
    expect(triggeredIds(over)).toEqual(["PERF-L1"]);
    over["/en"].clientMessages.present = false;
    expect(triggeredIds(over)).toEqual([]);
  });

  it("PERF-L2 needs both a long total blocking time and a landing-motion share of 0.4", () => {
    const over = justUnder();
    over["/en"].tbtMs = 201;
    over["/en"].loaf.landingMotionShare = 0.4;
    expect(triggeredIds(over)).toEqual(["PERF-L2"]);
    over["/en"].loaf.landingMotionShare = 0.39;
    expect(triggeredIds(over)).toEqual([]);
    const shareOnly = justUnder();
    shareOnly["/en"].loaf.landingMotionShare = 0.9;
    expect(triggeredIds(shareOnly)).toEqual([]);
  });

  it("PERF-L3 triggers when the median LCP is above 2500 ms on any locale", () => {
    const over = { ...justUnder(), "/vi": { ...justUnder()["/en"], lcpMs: 2501 } };
    expect(triggeredIds(over)).toEqual(["PERF-L3"]);
  });

  it("PERF-L4 triggers on a median cls above 0.05, a run above 0.1 or a scroll shift above 0.05", () => {
    const median = justUnder();
    median["/en"].cls = 0.051;
    expect(triggeredIds(median)).toEqual(["PERF-L4"]);
    const worstRun = justUnder();
    worstRun["/en"].clsMax = 0.101;
    expect(triggeredIds(worstRun)).toEqual(["PERF-L4"]);
    const scroll = justUnder();
    scroll["/en"].scroll.layoutShift = 0.051;
    expect(triggeredIds(scroll)).toEqual(["PERF-L4"]);
  });

  it("PERF-L5 triggers on a slow-frame share above 0.05 or a longest animation frame above 100 ms", () => {
    const slow = justUnder();
    slow["/en"].scroll.slowFrameShare = 0.051;
    expect(triggeredIds(slow)).toEqual(["PERF-L5"]);
    const loaf = justUnder();
    loaf["/en"].scroll.maxLoafMs = 101;
    expect(triggeredIds(loaf)).toEqual(["PERF-L5"]);
  });

  it("PERF-L6 triggers when the median interaction latency is above 200 ms", () => {
    const over = justUnder();
    over["/en"].interactionMaxMs = 201;
    expect(triggeredIds(over)).toEqual(["PERF-L6"]);
  });

  it("D15-SEO triggers on a failed checklist item or a Lighthouse SEO below 100", () => {
    const failed = justUnder();
    failed["/en"].seo = { passed: 11, total: 12, failures: [{ id: "title" }] };
    expect(triggeredIds(failed)).toEqual(["D15-SEO"]);
    const lighthouse = justUnder();
    lighthouse["/en"].lighthouse = { performance: 95, seo: 99, accessibility: 95 };
    expect(triggeredIds(lighthouse)).toEqual(["D15-SEO"]);
    lighthouse["/en"].lighthouse = { performance: 95, seo: 100, accessibility: 90 };
    expect(triggeredIds(lighthouse)).toEqual([]);
  });

  it("D15-A11Y triggers on a serious or critical axe violation or a Lighthouse accessibility below 90", () => {
    const serious = justUnder();
    serious["/en"].a11y.violations.push({ id: "color-contrast", impact: "serious" });
    expect(triggeredIds(serious)).toEqual(["D15-A11Y"]);
    const critical = justUnder();
    critical["/en"].a11y.violations = [{ id: "button-name", impact: "critical" }];
    expect(triggeredIds(critical)).toEqual(["D15-A11Y"]);
    const lighthouse = justUnder();
    lighthouse["/en"].lighthouse = { performance: 95, seo: 100, accessibility: 89 };
    expect(triggeredIds(lighthouse)).toEqual(["D15-A11Y"]);
  });

  it("reports a missing measurement as not triggered with a null measured value", () => {
    const results = evaluateLevers({ "/en": { lcpMs: 2000 } } as never) as { id: string; triggered: boolean; measured: unknown }[];
    expect(results.filter((result) => result.triggered)).toEqual([]);
    expect(results.find((result) => result.id === "PERF-L5")?.measured).toBeNull();
  });
});

describe("markdownReport", () => {
  it("prints a per-path table and a lever table", () => {
    const summary = summarize([run()]);
    const text = markdownReport(summary as never, evaluateLevers(summary as never) as never);
    expect(text).toContain("| /en |");
    expect(text).toContain("PERF-L1");
    expect(text).toContain("estimate");
  });
});
