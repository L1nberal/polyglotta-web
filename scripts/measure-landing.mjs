#!/usr/bin/env node
// Lab measurement of the built landing page over the Chrome DevTools protocol (G-06-4, PUB-01, PUB-02, D-15).
// Dependency-free: Node built-ins and the global WebSocket only; nothing is installed. Everything it prints
// is a LAB PROXY measured in a local Chromium against a local production build, never a Lighthouse score
// (PUB-02 prohibition), and it never ships a beacon or a third-party request to visitors (PUB-01).
//
//   node apps/web/scripts/measure-landing.mjs --serve --port 4317 --paths /en --runs 1 --out result.json
//
// Flags:
//   --base <url>     origin to measure; only http://localhost:P or http://127.0.0.1:P, never port 3000
//   --serve          start `next start -p P` from apps/web (the build must already exist), stop it on exit
//   --port <P>       port for --serve (and the default base, http://localhost:P)
//   --paths <list>   comma list of paths, for example /en,/vi (default /en)
//   --runs <N>       cold runs per path, each in its own Chromium with a fresh user-data directory
//   --out <file>     JSON output file
//   --chrome <path>  Chromium binary (default CHROME_PATH, then the Playwright Chromium on this machine)
//   --profile <name> mobile (default: throttled phone load, interaction proxy, axe-core, SEO checklist) or
//                    desktop-scroll (1440x900, CPU x2, scripted scroll from top to footer)
//   --probe h1-lines count the lines the h1 wraps to at --viewports 1280x800,1440x900,1920x1080
//                    (reduced motion forced); writes `probes` and prints "H1-LINES <path> <viewport> <lines>"
//   --levers         print "LEVER <id> TRIGGERED|not-triggered measured=<v> threshold=<t>" for the lever
//                    catalog (perf-metrics.mjs LEVERS) and add `levers` to the JSON
//   --markdown       print the per-path median table and the lever table for 06-PERF-BASELINE.md
//
// Real Lighthouse is NOT driven from here: the developer chose "cdp-only" (06-48 Task 2), so the performance
// score is an estimate, accessibility is axe-core and SEO is a scripted checklist (PUB-02: lab proxies).
//
// --out JSON: { profile, base, runs: [ { path, run, ...metrics } ], summary: { "<path>": { ... } }, levers?, probes? }
//
// Exit codes: 0 ok, 1 measurement failure, 2 refused argument.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import {
  DESKTOP_SCROLL_PROFILE,
  MOBILE_PROFILE,
  estimatePerformanceScore,
  evaluateLevers,
  markdownReport,
  percentile,
  summarize,
  totalBlockingTime,
} from "./perf-metrics.mjs";

const scriptsDir = fileURLToPath(new URL(".", import.meta.url));
const webDir = join(scriptsDir, "..");
const repoRoot = join(webDir, "..", "..");
const DEFAULT_CHROME = join(
  homedir(),
  "Library/Caches/ms-playwright/chromium-1181/chrome-mac/Chromium.app/Contents/MacOS/Chromium",
);

const QUIET_MS = 5_000; // no long task for this long after load ends the measurement window
const WINDOW_CAP_MS = 25_000; // hard cap, measured from navigation start
const NAVIGATION_TIMEOUT_MS = 90_000;
const SERVER_TIMEOUT_MS = 60_000;

// ---------------------------------------------------------------------------------------------------------
// Cleanup: the browser, its profile directory and the server are removed on every exit path.
// ---------------------------------------------------------------------------------------------------------
const disposers = new Set();
function runDisposers() {
  for (const dispose of [...disposers]) {
    disposers.delete(dispose);
    try {
      dispose();
    } catch {
      // best effort: never let one failing cleanup stop the others
    }
  }
}
process.on("exit", runDisposers);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    runDisposers();
    process.exit(130);
  });
}

/** Kill a detached child and everything in its process group (`next start` forks a worker). */
function killGroup(pid) {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

function fail(message, code = 1) {
  console.error(`MEASURE FAIL: ${message}`);
  process.exit(code);
}

// ---------------------------------------------------------------------------------------------------------
// Arguments and the local-only guard (T-06-95).
// ---------------------------------------------------------------------------------------------------------
const BOOLEAN_FLAGS = new Set(["serve", "help", "levers", "markdown"]);

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) fail(`unexpected argument ${token}`, 2);
    const eq = token.indexOf("=");
    const name = token.slice(2, eq === -1 ? undefined : eq);
    if (BOOLEAN_FLAGS.has(name)) {
      args[name] = true;
    } else if (eq !== -1) {
      args[name] = token.slice(eq + 1);
    } else {
      index += 1;
      if (index >= argv.length) fail(`missing value for --${name}`, 2);
      args[name] = argv[index];
    }
  }
  return args;
}

/** Only http on localhost or 127.0.0.1 with an explicit port other than 3000 may be measured. */
function assertLocalBase(base) {
  let url;
  try {
    url = new URL(base);
  } catch {
    fail(`refusing ${base}`, 2);
  }
  const hostOk = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "http:" || !hostOk || url.port === "" || url.port === "3000") {
    fail(`refusing ${base}`, 2);
  }
  return url;
}

function portAcceptsConnections(port) {
  const probe = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ port, host });
      socket.once("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.once("error", () => resolve(false));
    });
  return Promise.all([probe("127.0.0.1"), probe("::1")]).then((answers) => answers.some(Boolean));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------------------------
// Server (only with --serve).
// ---------------------------------------------------------------------------------------------------------
async function startServer(port, base, firstPath) {
  if (await portAcceptsConnections(port)) fail(`port ${port} already accepts connections; refusing to start a server on it`, 2);
  const nextBin = join(webDir, "node_modules", ".bin", "next");
  if (!existsSync(nextBin)) fail(`${nextBin} not found; run pnpm install first`);
  if (!existsSync(join(webDir, ".next", "BUILD_ID"))) fail("no production build in .next; run the build first");

  const child = spawn(nextBin, ["start", "-p", String(port)], {
    cwd: webDir,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  let exited = false;
  let tail = "";
  const keep = (chunk) => {
    tail = (tail + chunk.toString()).slice(-2_000);
  };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  child.on("exit", () => {
    exited = true;
  });
  disposers.add(() => killGroup(child.pid));

  const deadline = Date.now() + SERVER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (exited) fail(`next start exited early:\n${tail}`);
    try {
      const response = await fetch(new URL(firstPath, base), { redirect: "manual" });
      if (response.status === 200) return;
    } catch {
      // not listening yet
    }
    await sleep(500);
  }
  fail(`${firstPath} did not answer 200 within ${SERVER_TIMEOUT_MS / 1000} s:\n${tail}`);
}

// ---------------------------------------------------------------------------------------------------------
// Chromium and the DevTools protocol (T-06-94: random loopback port, fresh profile, always killed).
// ---------------------------------------------------------------------------------------------------------
async function launchBrowser(chromePath) {
  const userDataDir = mkdtempSync(join(tmpdir(), "measure-landing-"));
  const child = spawn(
    chromePath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--mute-audio",
      "about:blank",
    ],
    { detached: true, stdio: "ignore" },
  );
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    disposers.delete(dispose);
    killGroup(child.pid);
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  disposers.add(dispose);

  const portFile = join(userDataDir, "DevToolsActivePort");
  const deadline = Date.now() + 20_000;
  while (!existsSync(portFile)) {
    if (exited) {
      dispose();
      fail(`Chromium exited before opening a DevTools port (${chromePath})`);
    }
    if (Date.now() > deadline) {
      dispose();
      fail("Chromium did not write DevToolsActivePort within 20 s");
    }
    await sleep(50);
  }
  // The file is written in two steps; wait for the path line.
  let lines = [];
  while (lines.length < 2 && Date.now() < deadline) {
    lines = readFileSync(portFile, "utf8").split("\n").filter(Boolean);
    if (lines.length < 2) await sleep(50);
  }
  if (lines.length < 2) {
    dispose();
    fail("DevToolsActivePort is incomplete");
  }
  return { endpoint: `ws://127.0.0.1:${lines[0]}${lines[1]}`, dispose };
}

class CdpConnection {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    socket.addEventListener("message", (event) => this.#onMessage(JSON.parse(String(event.data))));
  }

  static connect(url) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      socket.addEventListener("open", () => resolve(new CdpConnection(socket)), { once: true });
      socket.addEventListener("error", () => reject(new Error(`could not connect to ${url}`)), { once: true });
    });
  }

  #onMessage(message) {
    if (message.id !== undefined) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
      else pending.resolve(message.result ?? {});
      return;
    }
    for (const listener of this.listeners) {
      if (listener.method === message.method && listener.sessionId === (message.sessionId ?? undefined)) {
        listener.handler(message.params ?? {});
      }
    }
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method}: no answer within 60 s`));
      }, 60_000);
      this.pending.set(id, {
        method,
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  on(method, sessionId, handler) {
    this.listeners.push({ method, sessionId, handler });
  }

  close() {
    try {
      this.socket.close();
    } catch {
      // already closed
    }
  }
}

/** A flattened session on one target: send/on/once scoped to its sessionId. */
function sessionOf(connection, sessionId) {
  return {
    send: (method, params) => connection.send(method, params, sessionId),
    on: (method, handler) => connection.on(method, sessionId, handler),
    once: (method, timeoutMs, label = method) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${label}: not seen within ${timeoutMs / 1000} s`)), timeoutMs);
        connection.on(method, sessionId, (params) => {
          clearTimeout(timer);
          resolve(params);
        });
      }),
  };
}

/** Evaluate an expression in the page and return its value. */
async function evaluate(page, expression) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(`page evaluation failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
}

// Runs before any page script. Everything is buffered on window.__perf and read back after the quiet window.
const OBSERVER_SOURCE = `(() => {
  if (window.top !== window || window.__perf) return;
  const perf = (window.__perf = { fcp: null, lcp: [], shifts: [], longTasks: [], loaf: [], events: [], lastLongTaskEnd: 0, loadAt: null });
  const describe = (node) => {
    if (!node) return null;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return { tag: "#" + node.nodeName };
    const data = {};
    for (const attr of el.attributes) if (attr.name.startsWith("data-")) data[attr.name] = String(attr.value).slice(0, 60);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      className: typeof el.className === "string" ? el.className.slice(0, 120) : null,
      data,
      text: (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 80),
      inHeroDemo: !!el.closest("[data-demo-root]"),
      isH1: el.tagName === "H1",
      inH1: !!el.closest("h1"),
    };
  };
  const observe = (type, handler, options) => {
    try {
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) handler(entry); }).observe({ type, buffered: true, ...options });
    } catch (_) {}
  };
  observe("paint", (e) => { if (e.name === "first-contentful-paint") perf.fcp = e.startTime; });
  observe("largest-contentful-paint", (e) => perf.lcp.push({ startTime: e.startTime, size: e.size, url: e.url || null, element: describe(e.element) }));
  observe("layout-shift", (e) => perf.shifts.push({
    value: e.value, startTime: e.startTime, hadRecentInput: e.hadRecentInput,
    sources: (e.sources || []).map((s) => describe(s.node)),
  }));
  observe("longtask", (e) => {
    perf.longTasks.push({ start: e.startTime, duration: e.duration });
    perf.lastLongTaskEnd = Math.max(perf.lastLongTaskEnd, e.startTime + e.duration);
  });
  observe("long-animation-frame", (e) => perf.loaf.push({
    start: e.startTime, duration: e.duration, blocking: e.blockingDuration,
    scripts: (e.scripts || []).map((s) => ({ sourceURL: s.sourceURL, duration: s.duration, invoker: s.invoker })),
  }));
  observe("event", (e) => {
    const el = e.target && e.target.nodeType === 1 ? e.target : null;
    const target = !el ? null
      : el.closest("[data-demo-toggle]") ? "demo-toggle"
      : el.closest('header [role="combobox"]') ? "language-trigger"
      : "other";
    perf.events.push({ name: e.name, duration: e.duration, startTime: e.startTime, interactionId: e.interactionId, target });
  }, { durationThreshold: 16 });
  addEventListener("load", () => { perf.loadAt = performance.now(); });
})();`;

// ---------------------------------------------------------------------------------------------------------
// Pure post-processing of what the page and the network reported.
// ---------------------------------------------------------------------------------------------------------

/** Cumulative layout shift as Chrome reports it: the largest session window (gap under 1 s, span under 5 s). */
function computeCls(shifts) {
  const counted = shifts.filter((shift) => !shift.hadRecentInput).sort((a, b) => a.startTime - b.startTime);
  let best = 0;
  let windowSum = 0;
  let windowStart = 0;
  let previous = 0;
  for (const shift of counted) {
    const newWindow = windowSum === 0 || shift.startTime - previous > 1_000 || shift.startTime - windowStart > 5_000;
    if (newWindow) {
      windowSum = 0;
      windowStart = shift.startTime;
    }
    windowSum += shift.value;
    previous = shift.startTime;
    best = Math.max(best, windowSum);
  }
  return best;
}

/**
 * Long-animation-frame summary. landingMotionShare is the script time spent in lazily loaded scripts
 * (requested after DOMContentLoaded: the landing motion modules) divided by all script time after FCP.
 */
function summariseLoaf(frames, { lazyUrls = new Set(), fcpMs = 0 } = {}) {
  const totalMs = frames.reduce((sum, frame) => sum + frame.duration, 0);
  const blockingMs = frames.reduce((sum, frame) => sum + (frame.blocking ?? 0), 0);
  const bySource = new Map();
  let scriptMsAfterFcp = 0;
  let lazyScriptMsAfterFcp = 0;
  for (const frame of frames) {
    for (const script of frame.scripts) {
      if (!script.sourceURL) continue;
      bySource.set(script.sourceURL, (bySource.get(script.sourceURL) ?? 0) + script.duration);
      if (frame.start >= fcpMs) {
        scriptMsAfterFcp += script.duration;
        if (lazyUrls.has(script.sourceURL)) lazyScriptMsAfterFcp += script.duration;
      }
    }
  }
  const topScripts = [...bySource.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([sourceURL, durationMs]) => ({ sourceURL, durationMs: Math.round(durationMs) }));
  return {
    count: frames.length,
    maxMs: Math.round(Math.max(0, ...frames.map((frame) => frame.duration))),
    totalMs: Math.round(totalMs),
    blockingMs: Math.round(blockingMs),
    landingMotionShare: scriptMsAfterFcp > 0 ? Number((lazyScriptMsAfterFcp / scriptMsAfterFcp).toFixed(3)) : 0,
    topScripts,
  };
}

function summariseNetwork(requests, domContentTs) {
  const finished = [...requests.values()].filter((request) => request.endTs !== undefined && !request.url.startsWith("data:"));
  const t0 = Math.min(...[...requests.values()].map((request) => request.startTs));
  const relative = (ts) => Math.round((ts - t0) * 1000);
  const scripts = finished.filter((request) => request.type === "Script");
  const bucket = (items) => ({
    count: items.length,
    transferBytes: items.reduce((sum, request) => sum + (request.encoded ?? 0), 0),
    top: [...items]
      .sort((a, b) => (b.encoded ?? 0) - (a.encoded ?? 0))
      .slice(0, 5)
      .map((request) => ({ url: shortUrl(request.url), bytes: request.encoded ?? 0 })),
  });
  const isEager = (request) => domContentTs === null || request.startTs <= domContentTs;
  const documentRequest = finished.find((request) => request.type === "Document");
  return {
    documentBytes: documentRequest?.encoded ?? null,
    documentStatus: documentRequest?.status ?? null,
    documentRobotsHeader: documentRequest?.robotsHeader ?? null,
    lazyUrls: new Set(scripts.filter((request) => !isEager(request)).map((request) => request.url)),
    scripts: { eager: bucket(scripts.filter(isEager)), lazy: bucket(scripts.filter((request) => !isEager(request))) },
    fonts: finished
      .filter((request) => request.type === "Font")
      .map((request) => ({
        url: shortUrl(request.url),
        bytes: request.encoded ?? 0,
        startMs: relative(request.startTs),
        endMs: relative(request.endTs),
      })),
  };
}

function shortUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Page setup shared by every mode: its own Chromium, its own user-data directory, its own browser context.
// ---------------------------------------------------------------------------------------------------------
async function openPage(chromePath, profile, { mediaFeatures = [] } = {}) {
  const browser = await launchBrowser(chromePath);
  let connection;
  try {
    connection = await CdpConnection.connect(browser.endpoint);
    const { browserContextId } = await connection.send("Target.createBrowserContext", { disposeOnDetach: true });
    const { targetId } = await connection.send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await connection.send("Target.attachToTarget", { targetId, flatten: true });
    const page = sessionOf(connection, sessionId);

    await page.send("Page.enable");
    await page.send("Network.enable");
    await page.send("Runtime.enable");
    await page.send("Network.setCacheDisabled", { cacheDisabled: profile.cacheDisabled });
    await page.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: profile.latencyMs,
      downloadThroughput: profile.downloadBytesPerSecond,
      uploadThroughput: profile.uploadBytesPerSecond,
    });
    await page.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuSlowdown });
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: profile.width,
      height: profile.height,
      deviceScaleFactor: profile.deviceScaleFactor,
      mobile: profile.mobile,
    });
    await page.send("Emulation.setTouchEmulationEnabled", profile.touch ? { enabled: true, maxTouchPoints: 1 } : { enabled: false });
    await page.send("Emulation.setUserAgentOverride", { userAgent: profile.userAgent });
    if (mediaFeatures.length > 0) await page.send("Emulation.setEmulatedMedia", { features: mediaFeatures });
    // A background target reports no paints and no LCP; keep it visible and focused.
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await page.send("Page.bringToFront");
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: OBSERVER_SOURCE });
    return {
      page,
      close: () => {
        connection.close();
        browser.dispose();
      },
    };
  } catch (error) {
    connection?.close();
    browser.dispose();
    throw error;
  }
}

/** Navigate and wait for the load event. */
async function navigate(page, base, path) {
  const loaded = page.once("Page.loadEventFired", NAVIGATION_TIMEOUT_MS, "Page.loadEventFired");
  loaded.catch(() => {}); // a failed navigation must not leave an unhandled rejection behind
  const url = new URL(path, base).toString();
  const navigation = await page.send("Page.navigate", { url });
  if (navigation.errorText) throw new Error(`navigation to ${url} failed: ${navigation.errorText}`);
  await loaded;
  return url;
}

// ---------------------------------------------------------------------------------------------------------
// Facts that do not need a browser: the client catalog share of the landing HTML (PERF-L1).
// ---------------------------------------------------------------------------------------------------------
const SERVER_ONLY_NAMESPACES = ["legal", "meta"]; // mirrors src/app/[locale]/layout.tsx

async function staticFacts(origin, path) {
  const locale = path.split("/")[1] ?? "";
  const url = new URL(path, origin).toString();
  let html = null;
  try {
    html = await (await fetch(url)).text();
  } catch {
    // the browser run will report the real failure
  }
  const documentGzipBytes = html === null ? null : gzipSync(html).length;
  const catalogFile = join(webDir, "messages", `${locale}.json`);
  if (html === null || !/^[a-z]{2}$/.test(locale) || !existsSync(catalogFile)) {
    return { clientMessages: null, documentGzipBytes };
  }
  const messages = JSON.parse(readFileSync(catalogFile, "utf8"));
  const client = Object.fromEntries(Object.entries(messages).filter(([namespace]) => !SERVER_ONLY_NAMESPACES.includes(namespace)));
  const json = JSON.stringify(client);
  const placeholder = messages.analysis?.placeholder;
  const present =
    typeof placeholder === "string" && (html.includes(placeholder) || html.includes(JSON.stringify(placeholder).slice(1, -1)));
  return {
    clientMessages: { present, rawBytes: Buffer.byteLength(json), gzipBytes: gzipSync(json).length },
    documentGzipBytes,
  };
}

// ---------------------------------------------------------------------------------------------------------
// In-page probes run after the quiet window: interaction latency, axe-core, SEO checklist.
// ---------------------------------------------------------------------------------------------------------
async function tapAt(page, point) {
  await page.send("Input.synthesizeTapGesture", { x: point.x, y: point.y });
}

async function pressEscape(page) {
  for (const type of ["keyDown", "keyUp"]) {
    await page.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  }
}

/** Interaction proxy: tap the demo Pause button and the header language trigger, read Event Timing. */
async function measureInteraction(page) {
  const centreOf = (selector) =>
    evaluate(
      page,
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`,
    );

  const tapped = { "demo-toggle": false, "language-trigger": false };
  const demo = await centreOf("[data-demo-toggle]");
  if (demo) {
    await tapAt(page, demo);
    tapped["demo-toggle"] = true;
    await sleep(1_000);
  }
  const trigger = await centreOf('header [role="combobox"]');
  if (trigger) {
    await tapAt(page, trigger);
    tapped["language-trigger"] = true;
    await sleep(1_000);
    await pressEscape(page);
    await sleep(500);
  }

  const events = (await evaluate(page, "window.__perf.events")).filter((entry) => entry.interactionId > 0);
  const maxFor = (target) => {
    if (!tapped[target]) return null;
    const durations = events.filter((entry) => entry.target === target).map((entry) => entry.duration);
    return durations.length === 0 ? 0 : Math.max(...durations);
  };
  const anyTapped = tapped["demo-toggle"] || tapped["language-trigger"];
  return {
    maxMs: anyTapped ? Math.max(0, ...events.map((entry) => entry.duration)) : null,
    demoToggleMs: maxFor("demo-toggle"),
    languageTriggerMs: maxFor("language-trigger"),
    interactions: events.length,
    note: "Event Timing durationThreshold 16 ms: 0 means every handled event finished under 16 ms",
  };
}

/** axe-core from the existing locked install, injected with Runtime.evaluate; no package change. */
function findAxe() {
  const pnpmDir = join(repoRoot, "node_modules", ".pnpm");
  if (!existsSync(pnpmDir)) return null;
  const directory = readdirSync(pnpmDir)
    .filter((name) => name.startsWith("axe-core@"))
    .sort()
    .pop();
  if (!directory) return null;
  const file = join(pnpmDir, directory, "node_modules", "axe-core", "axe.min.js");
  return existsSync(file) ? file : null;
}

async function runAxe(page) {
  const file = findAxe();
  if (!file) return { available: false, reason: "node_modules/.pnpm/axe-core@*/node_modules/axe-core/axe.min.js not found", violations: [] };
  await evaluate(page, `${readFileSync(file, "utf8")}\n;0`);
  const violations = await evaluate(
    page,
    `axe.run(document, { resultTypes: ["violations"] }).then((result) => result.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.slice(0, 3).map((node) => String(node.target)),
    })))`,
  );
  const byImpact = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const violation of violations) if (violation.impact in byImpact) byImpact[violation.impact] += 1;
  return { available: true, version: file.match(/axe-core@([^/]+)/)?.[1] ?? null, byImpact, violations };
}

const GENERIC_LINK_TEXT = new Set(["click here", "click this", "here", "this", "link", "more", "read more", "learn more", "go", "start"]);

/** A scripted mirror of the Lighthouse SEO audits; a lab proxy, not Lighthouse. */
async function runSeoChecklist(page, { origin, path, status, robotsHeader }) {
  const dom = await evaluate(
    page,
    `(() => {
      const attr = (selector, name) => document.querySelector(selector)?.getAttribute(name) ?? null;
      let total = 0, legible = 0;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const parent = node.parentElement;
        if (!parent || parent.closest("script,style,noscript,template")) continue;
        const style = getComputedStyle(parent);
        if (style.display === "none" || style.visibility === "hidden") continue;
        total += 1;
        if (parseFloat(style.fontSize) >= 12) legible += 1;
      }
      return {
        title: document.title,
        description: attr('meta[name="description"]', "content"),
        htmlLang: document.documentElement.getAttribute("lang"),
        viewport: attr('meta[name="viewport"]', "content"),
        canonical: attr('link[rel="canonical"]', "href"),
        hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((el) => ({ lang: el.getAttribute("hreflang"), href: el.getAttribute("href") })),
        robots: attr('meta[name="robots"]', "content"),
        anchors: [...document.querySelectorAll("a[href]")].map((el) => ({ href: el.getAttribute("href"), text: (el.textContent || "").trim().toLowerCase() })),
        images: [...document.querySelectorAll("img")].map((el) => ({ hasAlt: el.hasAttribute("alt"), src: (el.getAttribute("src") || "").slice(0, 80) })),
        jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((el) => { try { JSON.parse(el.textContent); return true; } catch (_) { return false; } }),
        text: { total, legible },
      };
    })()`,
  );

  const locale = path.split("/")[1];
  const absolute = (href) => typeof href === "string" && /^https?:\/\//.test(href);
  const trim = (value) => (value.length > 1 ? value.replace(/\/$/, "") : value);
  const expectedCanonical = trim(new URL(path, origin).toString());
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok, detail });

  add("http-200", status === 200, `document status ${status}`);
  add("title", dom.title.trim().length > 0, "empty <title>");
  add("meta-description", (dom.description ?? "").trim().length > 0, "missing or empty meta description");
  add("html-lang", dom.htmlLang === locale, `html lang "${dom.htmlLang}" for path locale "${locale}"`);
  add("viewport", /width\s*=\s*device-width/.test(dom.viewport ?? ""), `viewport "${dom.viewport}"`);
  add(
    "canonical",
    absolute(dom.canonical) && trim(dom.canonical) === expectedCanonical,
    `canonical "${dom.canonical}", expected "${expectedCanonical}"`,
  );
  const missingHreflang = ["vi", "en", "zh", "x-default"].filter(
    (lang) => !dom.hreflang.some((entry) => entry.lang === lang && absolute(entry.href)),
  );
  add("hreflang", missingHreflang.length === 0, `missing or relative hreflang: ${missingHreflang.join(", ")}`);
  const noindex = /noindex/i.test(dom.robots ?? "") || /noindex/i.test(robotsHeader ?? "");
  add("indexable", !noindex, `noindex in robots meta "${dom.robots}" or X-Robots-Tag "${robotsHeader}"`);
  const badLinks = dom.anchors.filter((anchor) => /^javascript:/i.test(anchor.href) || GENERIC_LINK_TEXT.has(anchor.text));
  add("links-crawlable", badLinks.length === 0, `${badLinks.length} link(s): ${badLinks.slice(0, 3).map((a) => a.href).join(", ")}`);
  const noAlt = dom.images.filter((image) => !image.hasAlt);
  add("image-alt", noAlt.length === 0, `${noAlt.length} img without alt: ${noAlt.slice(0, 3).map((i) => i.src).join(", ")}`);
  add("structured-data", dom.jsonLd.every(Boolean), "an application/ld+json block does not parse");
  const share = dom.text.total === 0 ? 1 : dom.text.legible / dom.text.total;
  add("legible-font-size", share >= 0.6, `${Math.round(share * 100)}% of text nodes at 12 px or more, need 60%`);

  const failures = checks.filter((check) => !check.ok).map((check) => ({ id: check.id, detail: check.detail }));
  return { passed: checks.length - failures.length, total: checks.length, failures };
}

// ---------------------------------------------------------------------------------------------------------
// Mode 1: one cold mobile run.
// ---------------------------------------------------------------------------------------------------------
async function measureOnce(origin, path, chromePath, profile, shared) {
  const tab = await openPage(chromePath, profile);
  try {
    const { page } = tab;
    const requests = new Map();
    page.on("Network.requestWillBeSent", (params) => {
      if (!requests.has(params.requestId)) {
        requests.set(params.requestId, { url: params.request.url, type: params.type, startTs: params.timestamp });
      }
    });
    page.on("Network.responseReceived", (params) => {
      const request = requests.get(params.requestId);
      if (!request) return;
      request.status = params.response.status;
      const headers = params.response.headers ?? {};
      const robots = Object.entries(headers).find(([name]) => name.toLowerCase() === "x-robots-tag");
      if (robots) request.robotsHeader = String(robots[1]);
    });
    page.on("Network.loadingFinished", (params) => {
      const request = requests.get(params.requestId);
      if (request) {
        request.endTs = params.timestamp;
        request.encoded = params.encodedDataLength;
      }
    });
    let domContentTs = null;
    page.on("Page.domContentEventFired", (params) => {
      domContentTs = params.timestamp;
    });

    await navigate(page, origin, path);

    // Quiet window: stop when no long task has run for QUIET_MS after load, or WINDOW_CAP_MS after navigation.
    let state;
    for (;;) {
      state = await evaluate(
        page,
        "({ now: performance.now(), lastLongTaskEnd: window.__perf.lastLongTaskEnd, loadAt: window.__perf.loadAt ?? performance.now() })",
      );
      const quietSince = Math.max(state.lastLongTaskEnd, state.loadAt);
      if (state.now - quietSince >= QUIET_MS || state.now >= WINDOW_CAP_MS) break;
      await sleep(250);
    }

    const collected = await evaluate(
      page,
      `({ perf: window.__perf, now: performance.now(), entranceRan: document.querySelector('h1[data-entrance="done"]') !== null })`,
    );
    const { perf } = collected;
    const lcpEntry = perf.lcp.length > 0 ? perf.lcp[perf.lcp.length - 1] : null;
    const fcpMs = perf.fcp === null ? null : Math.round(perf.fcp);
    const lcpMs = lcpEntry ? Math.round(lcpEntry.startTime) : null;
    const cls = Number(computeCls(perf.shifts).toFixed(4));
    const tbtMs = fcpMs === null ? null : Math.round(totalBlockingTime(perf.longTasks, fcpMs, collected.now));
    const network = summariseNetwork(requests, domContentTs);

    // Everything below happens after the numbers above were taken, so it cannot disturb them. The CPU
    // throttle is lifted first: axe-core and the SEO checklist are not part of the throttled measurement.
    const interaction = await measureInteraction(page);
    await page.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const a11y = await runAxe(page);
    const seo = await runSeoChecklist(page, {
      origin,
      path,
      status: network.documentStatus,
      robotsHeader: network.documentRobotsHeader,
    });

    return {
      fcpMs,
      lcpMs,
      lcpElement: lcpEntry ? { ...lcpEntry.element, url: lcpEntry.url, size: lcpEntry.size } : null,
      cls,
      clsSources: [...perf.shifts]
        .sort((a, b) => b.value - a.value)
        .slice(0, 10)
        .map((shift) => ({ value: Number(shift.value.toFixed(4)), startTimeMs: Math.round(shift.startTime), sources: shift.sources })),
      tbtMs,
      longTasks: perf.longTasks.map((task) => ({ start: Math.round(task.start), duration: Math.round(task.duration) })),
      loaf: summariseLoaf(perf.loaf, { lazyUrls: network.lazyUrls, fcpMs: fcpMs ?? 0 }),
      entranceRan: collected.entranceRan,
      windowEndMs: Math.round(collected.now),
      estimatedScore:
        fcpMs === null || lcpMs === null ? null : estimatePerformanceScore({ fcpMs, lcpMs, tbtMs: tbtMs ?? 0, cls }),
      documentBytes: network.documentBytes,
      documentGzipBytes: shared.documentGzipBytes,
      scripts: network.scripts,
      fonts: network.fonts,
      interaction,
      a11y,
      seo,
      clientMessages: shared.clientMessages,
    };
  } finally {
    tab.close();
  }
}

// ---------------------------------------------------------------------------------------------------------
// Mode 2: desktop scroll smoothness.
// ---------------------------------------------------------------------------------------------------------
async function measureScroll(origin, path, chromePath, profile) {
  const tab = await openPage(chromePath, profile);
  try {
    const { page } = tab;
    await navigate(page, origin, path);
    const entranceDeadline = Date.now() + 6_000;
    while (Date.now() < entranceDeadline) {
      if (await evaluate(page, `document.querySelector('h1[data-entrance="done"]') !== null`)) break;
      await sleep(200);
    }
    await sleep(500);

    const before = await evaluate(
      page,
      `(() => {
        const frames = [];
        window.__frames = frames;
        const tick = (timestamp) => { frames.push(timestamp); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        return { scrollHeight: document.documentElement.scrollHeight, innerHeight: window.innerHeight };
      })()`,
    );
    await sleep(300); // let the recorder produce a few frames so the scroll start mark is inside the series
    const scrollStart = await evaluate(page, "performance.now()");
    const distance = Math.max(0, before.scrollHeight - before.innerHeight);
    if (distance > 0) {
      await page.send("Input.synthesizeScrollGesture", {
        x: Math.round(profile.width / 2),
        y: Math.round(profile.height / 2),
        yDistance: -distance,
        speed: profile.scrollSpeedPxPerSecond,
        gestureSourceType: "mouse",
      });
    }
    await sleep(300);
    const after = await evaluate(
      page,
      "({ frames: window.__frames, perf: window.__perf, end: performance.now(), scrollY: window.scrollY })",
    );

    const frames = after.frames.filter((timestamp) => timestamp >= scrollStart);
    const intervals = frames.slice(1).map((timestamp, index) => timestamp - frames[index]);
    const slow = intervals.filter((interval) => interval > 33.4).length;
    const loafs = after.perf.loaf.filter((frame) => frame.start >= scrollStart);
    const shift = after.perf.shifts
      .filter((entry) => entry.startTime >= scrollStart && !entry.hadRecentInput)
      .reduce((sum, entry) => sum + entry.value, 0);
    return {
      scroll: {
        frames: frames.length,
        p50Ms: percentile(intervals, 50) === null ? null : Number(percentile(intervals, 50).toFixed(1)),
        p95Ms: percentile(intervals, 95) === null ? null : Number(percentile(intervals, 95).toFixed(1)),
        slowFrameShare: intervals.length === 0 ? null : Number((slow / intervals.length).toFixed(4)),
        maxLoafMs: Math.round(Math.max(0, ...loafs.map((frame) => frame.duration))),
        layoutShift: Number(shift.toFixed(4)),
        scrollHeight: before.scrollHeight,
        distancePx: distance,
        reachedY: Math.round(after.scrollY),
        durationMs: Math.round(after.end - scrollStart),
      },
    };
  } finally {
    tab.close();
  }
}

// ---------------------------------------------------------------------------------------------------------
// Mode 3: how many lines the h1 wraps to at given desktop viewports (reduced motion forced).
// ---------------------------------------------------------------------------------------------------------
async function probeH1Lines(origin, path, chromePath, viewport) {
  const [width, height] = viewport.split("x").map(Number);
  const profile = {
    ...DESKTOP_SCROLL_PROFILE,
    name: "h1-lines",
    width,
    height,
    cpuSlowdown: 1,
  };
  const tab = await openPage(chromePath, profile, {
    mediaFeatures: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  try {
    const { page } = tab;
    await navigate(page, origin, path);
    await evaluate(page, "document.fonts.ready.then(() => true)");
    await sleep(500);
    const lines = await evaluate(
      page,
      `(() => {
        const h1 = document.querySelector("h1");
        if (!h1) return null;
        const style = getComputedStyle(h1);
        const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
        return Math.round(h1.getBoundingClientRect().height / lineHeight);
      })()`,
    );
    return { path, viewport, lines };
  } finally {
    tab.close();
  }
}

// ---------------------------------------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      "usage: node measure-landing.mjs [--base URL | --serve --port P] [--paths /en,/vi] [--runs N] [--out FILE] [--chrome PATH]\n" +
        "       [--profile mobile|desktop-scroll] [--probe h1-lines --viewports 1280x800,1440x900] [--levers] [--markdown]",
    );
    return;
  }

  const base = args.base ?? (args.port ? `http://localhost:${args.port}` : undefined);
  if (!base) fail("pass --base http://localhost:<port> or --serve --port <port>", 2);
  const origin = assertLocalBase(base);
  if ("lighthouse" in args) fail("--lighthouse is not supported: the Lighthouse decision for this tool is cdp-only", 2);
  const paths = (args.paths ?? "/en").split(",").map((entry) => entry.trim()).filter(Boolean);
  const runCount = Number.parseInt(args.runs ?? "1", 10);
  if (!Number.isInteger(runCount) || runCount < 1) fail(`refusing --runs ${args.runs}`, 2);
  const profileName = args.profile ?? "mobile";
  if (profileName !== "mobile" && profileName !== "desktop-scroll") fail(`refusing --profile ${profileName}`, 2);
  if (args.probe !== undefined && args.probe !== "h1-lines") fail(`refusing --probe ${args.probe}`, 2);
  const viewports = (args.viewports ?? "1280x800,1440x900,1920x1080").split(",").map((entry) => entry.trim());
  for (const viewport of viewports) if (!/^\d{3,5}x\d{3,5}$/.test(viewport)) fail(`refusing --viewports entry ${viewport}`, 2);
  const chromePath = args.chrome ?? process.env.CHROME_PATH ?? DEFAULT_CHROME;
  if (!existsSync(chromePath)) fail(`Chromium not found at ${chromePath}; pass --chrome or set CHROME_PATH`);
  const out = args.out ?? join(tmpdir(), `measure-landing-${Date.now()}.json`);

  if (args.serve) await startServer(Number(origin.port), origin.origin, paths[0]);

  // h1 line probe: one measurement per path and viewport, no runs.
  if (args.probe === "h1-lines") {
    const probes = [];
    for (const path of paths) {
      for (const viewport of viewports) {
        const probe = await probeH1Lines(origin.origin, path, chromePath, viewport);
        probes.push(probe);
        console.log(`H1-LINES ${probe.path} ${probe.viewport} ${probe.lines}`);
      }
    }
    writeFileSync(out, `${JSON.stringify({ base: origin.origin, probes }, null, 2)}\n`);
    console.log(`MEASURE OK ${out} probes=${probes.length}`);
    return;
  }

  const profile = profileName === "desktop-scroll" ? DESKTOP_SCROLL_PROFILE : MOBILE_PROFILE;
  const runs = [];
  for (const path of paths) {
    const shared = profileName === "mobile" ? await staticFacts(origin.origin, path) : null;
    for (let run = 1; run <= runCount; run += 1) {
      const metrics =
        profileName === "mobile"
          ? await measureOnce(origin.origin, path, chromePath, profile, shared)
          : await measureScroll(origin.origin, path, chromePath, profile);
      runs.push({ path, run, ...metrics });
    }
  }

  const summary = summarize(runs);
  const levers = args.levers || args.markdown ? evaluateLevers(summary) : null;
  const result = { profile, base: origin.origin, runs, summary, ...(args.levers ? { levers } : {}) };
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);

  const first = runs[0];
  if (profileName === "mobile") {
    console.log(`MEASURE OK ${out} lcp=${first.lcpMs} cls=${first.cls} tbt=${first.tbtMs}`);
    for (const [path, entry] of Object.entries(summary)) {
      console.log(
        `PATH ${path} runs=${entry.runs} fcp=${entry.fcpMs} lcp=${entry.lcpMs} cls=${entry.cls} tbt=${entry.tbtMs} interaction=${entry.interactionMaxMs} score-estimate=${entry.estimatedScore} seo=${entry.seo?.passed}/${entry.seo?.total} a11y-violations=${entry.a11y?.violations?.length ?? "n/a"}`,
      );
    }
  } else {
    const scroll = first.scroll;
    console.log(
      `MEASURE OK ${out} scroll frames=${scroll.frames} p50=${scroll.p50Ms} p95=${scroll.p95Ms} slow=${scroll.slowFrameShare} loaf=${scroll.maxLoafMs} shift=${scroll.layoutShift}`,
    );
  }
  if (args.levers) {
    for (const lever of levers) {
      console.log(`LEVER ${lever.id} ${lever.triggered ? "TRIGGERED" : "not-triggered"} measured=${lever.measured} threshold=${lever.threshold}`);
    }
  }
  if (args.markdown) console.log(`\n${markdownReport(summary, levers)}`);
}

main()
  .catch((error) => fail(error instanceof Error ? error.message : String(error)))
  .finally(() => {
    runDisposers();
  })
  .then(() => process.exit(process.exitCode ?? 0));
