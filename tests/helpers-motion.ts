/**
 * Shared jsdom stubs for tests that run real GSAP or the tour (Pitfall 9):
 * jsdom has no matchMedia, ResizeObserver, IntersectionObserver or scrollIntoView.
 * Import in a jsdom test file and call installMotionStubs() before rendering.
 */

let reducedMotion = false;
/** The viewport the width and height parts of a query are answered against (jsdom's default). */
let viewport = { width: 1024, height: 768 };

type Listener = (event: { matches: boolean; media: string }) => void;
type Registered = { query: string; listener: Listener };
const registered = new Set<Registered>();

/**
 * Flip the `prefers-reduced-motion: reduce` answer of the matchMedia stub and
 * notify every registered "change" listener, like toggling the OS setting live.
 */
export function setReducedMotion(reduce: boolean): void {
  reducedMotion = reduce;
  for (const { query, listener } of Array.from(registered)) {
    listener({ matches: matches(query), media: query });
  }
}

/**
 * Flip the stubbed viewport and notify every registered "change" listener, like resizing the
 * window. Also updates window.innerWidth / innerHeight, which GSAP and ScrollTrigger read.
 */
export function setViewport(next: { width: number; height: number }): void {
  viewport = { ...next };
  window.innerWidth = next.width;
  window.innerHeight = next.height;
  for (const { query, listener } of Array.from(registered)) {
    listener({ matches: matches(query), media: query });
  }
}

/** Answer one "and"-joined part of a media query. Unknown parts answer false. */
function matchesPart(part: string): boolean {
  const text = part.trim().replace(/^\(|\)$/g, "").trim();
  if (/^prefers-reduced-motion:\s*reduce$/.test(text)) return reducedMotion;
  if (/^prefers-reduced-motion:\s*no-preference$/.test(text)) return !reducedMotion;
  const size = /^(min|max)-(width|height):\s*(\d+(?:\.\d+)?)px$/.exec(text);
  if (size) {
    const actual = size[2] === "width" ? viewport.width : viewport.height;
    const limit = Number(size[3]);
    return size[1] === "min" ? actual >= limit : actual <= limit;
  }
  return false;
}

function matches(query: string): boolean {
  return query.split(/\band\b/).every(matchesPart);
}

class StubObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): unknown[] {
    return [];
  }
}

export function installMotionStubs(): void {
  viewport = { width: 1024, height: 768 };
  window.innerWidth = viewport.width;
  window.innerHeight = viewport.height;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => {
      const entries = new Map<Listener, Registered>();
      const add = (listener: Listener) => {
        if (entries.has(listener)) return;
        const entry = { query, listener };
        entries.set(listener, entry);
        registered.add(entry);
      };
      const remove = (listener: Listener) => {
        const entry = entries.get(listener);
        if (entry) registered.delete(entry);
        entries.delete(listener);
      };
      return {
        get matches() {
          return matches(query);
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, listener: Listener) => add(listener),
        removeEventListener: (_type: string, listener: Listener) => remove(listener),
        addListener: add,
        removeListener: remove,
        dispatchEvent: () => false,
      };
    },
  });
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = StubObserver;
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = StubObserver;
  Element.prototype.scrollIntoView = () => {};
  // ScrollTrigger calls window.scrollTo while refreshing; jsdom only logs "not implemented".
  window.scrollTo = () => {};
}
