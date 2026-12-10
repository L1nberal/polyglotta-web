/**
 * Scene engine for the app and auth motion layer (D-25, UI-SPEC Scene 8).
 *
 * This module has no GSAP import, not even a type import: AppMotion (the lazy root) hands in `gsap`
 * as a Tweener, and the recipes in scenes/ only talk to the SceneApi below. Feature components carry
 * `data-motion="..."` attributes and nothing else; one MutationObserver watches them.
 *
 * Two entrance modes, so nothing that is painted ever disappears:
 * - present: hooked nodes already in the DOM when the engine starts. They are never faded or offset
 *   from rest; a recipe may only `greet` (a small move that starts and ends at rest), and only when
 *   the engine starts within GREET_WINDOW_MS of navigation and before any interaction.
 * - inserted: hooked nodes added afterwards. A recipe `enter`s them with a fromTo that is applied in
 *   the observer callback (a microtask, before the next paint) and ends with clearProps.
 *
 * Safety rules enforced here for every recipe (UI-SPEC Scene 8, rules 1-10): only transforms and
 * opacity; protected nodes are never tween targets; the learner wins (any pointerdown or keydown
 * finishes running tweens, without reading the key, preventing default or stopping propagation);
 * while the tour cut-out exists nothing is created; entrances are force-completed after a fail-safe
 * timer; each recipe runs in try/catch; the number of simultaneously tweened nodes is capped; there
 * are no exit animations; cleanup removes everything it added.
 */
import {
  CLEAR_PROPS,
  CONTENT_BOUNDS,
  FAILSAFE_MS,
  GREET_WINDOW_MS,
  MAX_CONTENT_TWEENS,
  MAX_TOTAL_TWEENS,
} from "./motion-queries";

export type TweenVars = Record<string, unknown>;

/** What the engine needs from a tween: finish it and kill it. */
export interface TweenLike {
  progress(value?: number): unknown;
  /** Progress over every repeat; GSAP's `progress` only covers the current iteration. */
  totalProgress?(value?: number): unknown;
  kill(): unknown;
}

/** The minimal slice of `gsap` the engine and the recipes use. */
export interface Tweener {
  fromTo(targets: unknown, from: TweenVars, to: TweenVars): TweenLike;
  to(targets: unknown, vars: TweenVars): TweenLike;
  set(targets: unknown, vars: TweenVars): unknown;
  killTweensOf(targets: unknown): unknown;
}

/** `contextSafe` from gsap.matchMedia / useGSAP: wraps a callback so its tweens join the context. */
export type ContextSafe = <F extends (...args: never[]) => unknown>(fn: F) => F;

/** The attributes the observer reports to a recipe's attribute handler (UI-SPEC: A4, O2). */
export const OBSERVED_ATTRIBUTES = ["aria-pressed", "data-step"] as const;

export interface AttributeChange {
  name: string;
  value: string | null;
  oldValue: string | null;
  /** The element whose attribute changed (the hooked node itself or a descendant of it). */
  target: HTMLElement;
}

/** Everything a recipe may do. Every method applies the safety rules; none of them throws on a dropped target. */
export interface SceneApi {
  /** Animate nodes that were just inserted from the given offsets to rest. Bounded content motion. */
  enter(targets: unknown, from: TweenVars, to?: TweenVars): TweenLike | null;
  /** Move already painted nodes and bring them back to rest. Never changes opacity. */
  greet(targets: unknown, vars: TweenVars): TweenLike | null;
  /** Animate aria-hidden decorations (the documented exceptions of rule 9): no content bounds, still capped. */
  decorate(targets: unknown, from: TweenVars, to: TweenVars): TweenLike | null;
  /** The [data-motion-overlay] elements in a scope (the engine's root by default). */
  overlays(scope?: Element): HTMLElement[];
  /** Remove everything that is inside the overlays of a scope. */
  clearOverlays(scope?: Element): void;
  /** True when the engine would accept this node as a tween target right now. */
  canTween(node: Element): boolean;
}

export interface SceneRecipe {
  id: string;
  /** The `data-motion` value this recipe reacts to. */
  hook: string;
  /** A hooked node that was already in the DOM when the engine started. */
  present?: (node: HTMLElement, api: SceneApi) => void;
  /** A hooked node added after the engine started. */
  inserted?: (node: HTMLElement, api: SceneApi) => void;
  /** An aria-pressed or data-step change on the hooked node or a descendant. */
  attribute?: (node: HTMLElement, api: SceneApi, change: AttributeChange) => void;
  /**
   * Hook names inside this hook whose `inserted` handlers also run when this hook enters. Without it a
   * hooked node inside an entering hooked node is skipped.
   */
  nested?: readonly string[];
}

export interface ObserveScenesOptions {
  root: HTMLElement;
  tweener: Tweener;
  contextSafe?: ContextSafe;
  recipes: readonly SceneRecipe[];
  /** `performance.now()` when the module started; defaults to the time of this call. */
  startedAt?: number;
  /** The learner already interacted before the engine could listen: no greets. */
  interactedBefore?: boolean;
  /**
   * Whether a hooked node may be moved yet. A node that is not ready is remembered
   * and never moved (it is already painted at rest). AppMotion passes isReactOwned:
   * with route loading states, Next streams server HTML into the page before React
   * hydrates it, and moving such a node puts inline styles on it that the server
   * HTML lacks (a hydration mismatch). Defaults to every node being ready.
   */
  isReady?: (node: HTMLElement) => boolean;
}

/**
 * True once React owns a DOM node (it created it or hydrated it): React sets an own
 * `__reactFiber$<id>` property on every such node. Server HTML that is streamed in
 * and still waiting for hydration has none.
 */
export function isReactOwned(node: Element): boolean {
  return Object.keys(node).some((key) => key.startsWith("__reactFiber$"));
}

const HOOK = "[data-motion]";
const OVERLAY = "[data-motion-overlay]";
const TOUR = "[data-tour]";
const CUTOUT = "[data-tour-cutout]";
const FIELDS = 'input, textarea, select, [role="combobox"], [role="listbox"]';
const LIVE = '[role="status"], [role="alert"], [aria-live]';
const DIALOG_OR_MENU = '[role="dialog"], [role="alertdialog"], [role="menu"], dialog';
const SHELL = "header, nav";
const DECORATION = '[aria-hidden="true"]';

/** Rule 1: never passed to a tweener, whatever a recipe asks for. */
const FORBIDDEN_KEYS = new Set([
  "autoAlpha",
  "visibility",
  "display",
  "width",
  "height",
  "filter",
  "pointerEvents",
]);

/** The value an animated property rests at, used to build the end of an entrance. */
const REST_VALUES: Record<string, number> = {
  x: 0,
  y: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  rotationX: 0,
  rotationY: 0,
  opacity: 1,
};

type Timer = ReturnType<typeof setTimeout>;

interface Entry {
  tween: TweenLike | null;
  nodes: HTMLElement[];
  timer: Timer | null;
  done: boolean;
}

const isRecord = (value: unknown): value is TweenVars =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const clampTo = (value: unknown, limit: number): unknown =>
  typeof value === "number" ? Math.max(-limit, Math.min(limit, value)) : value;

/** Drop forbidden keys (rule 1) and, for content, clamp offsets to the bounds (rule 9). Keyframes too. */
function cleanVars(vars: TweenVars, options: { opacity: boolean; clamp: boolean }): TweenVars {
  const out: TweenVars = {};
  for (const [key, value] of Object.entries(vars)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (!options.opacity && key === "opacity") continue;
    if (key === "keyframes" && Array.isArray(value)) {
      out[key] = value.map((frame) => (isRecord(frame) ? cleanVars(frame, options) : frame));
      continue;
    }
    if (options.clamp && key === "x") out[key] = clampTo(value, CONTENT_BOUNDS.x);
    else if (options.clamp && key === "y") out[key] = clampTo(value, CONTENT_BOUNDS.y);
    else out[key] = value;
  }
  return out;
}

const seconds = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;

/** Length of a keyframes array in seconds (each frame defaults to 0.5 s, like GSAP). */
function keyframesLength(value: unknown): number | null {
  if (!Array.isArray(value)) return null;
  return value.reduce<number>((sum, frame) => sum + (isRecord(frame) ? seconds(frame.duration, 0.5) : 0), 0);
}

/** Total stagger offset of the last element, in seconds. */
function staggerSpan(stagger: unknown, count: number): number {
  if (count < 2) return 0;
  if (typeof stagger === "number") return Math.max(0, stagger) * (count - 1);
  if (isRecord(stagger)) {
    if (typeof stagger.amount === "number") return Math.max(0, stagger.amount);
    if (typeof stagger.each === "number") return Math.max(0, stagger.each) * (count - 1);
  }
  return 0;
}

/** Most extra plays a decoration may repeat (U1 bubble float: two up-and-down cycles = 3 repeats of a yoyo). */
const MAX_REPEATS = 3;

/** Extra plays of a repeating tween (the U1 bubble float). Infinite repeats are refused by the engine. */
function repeatCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(Math.floor(value), MAX_REPEATS) : 0;
}

function toElements(targets: unknown): HTMLElement[] {
  const list: unknown[] = [];
  if (targets === null || targets === undefined) return [];
  if (typeof (targets as { nodeType?: unknown }).nodeType === "number") list.push(targets);
  else if (typeof (targets as { length?: unknown }).length === "number") list.push(...Array.from(targets as ArrayLike<unknown>));
  const seen = new Set<unknown>();
  const elements: HTMLElement[] = [];
  for (const item of list) {
    if (seen.has(item)) continue;
    seen.add(item);
    if ((item as { nodeType?: unknown } | null)?.nodeType === 1) elements.push(item as HTMLElement);
  }
  return elements;
}

/** Rules 4 and 5: nodes that are never tween targets (their descendants may move). Checked at tween time. */
export function isTweenable(node: Element): boolean {
  if (!node.isConnected) return false;
  if (node.matches(FIELDS)) return false;
  // Programmatic focus targets: headings and list items with tabIndex -1.
  if (node.getAttribute("tabindex") === "-1") return false;
  if (node.matches(LIVE) || node.querySelector(LIVE)) return false;
  if (node.closest(DIALOG_OR_MENU)) return false;
  if (node.closest(SHELL)) return false;
  if (node.matches(TOUR) || node.querySelector(TOUR)) return false;
  return true;
}

export function observeScenes(options: ObserveScenesOptions): () => void {
  const { root, tweener, recipes } = options;
  const doc = root.ownerDocument;
  const contextSafe: ContextSafe = options.contextSafe ?? ((fn) => fn);
  const startedAt = options.startedAt ?? performance.now();
  const isReady = options.isReady ?? (() => true);

  const byHook = new Map<string, SceneRecipe[]>();
  for (const recipe of recipes) byHook.set(recipe.hook, [...(byHook.get(recipe.hook) ?? []), recipe]);

  /** Hooked nodes already handled (present at start, inserted once, or skipped): moves never replay. */
  const seen = new WeakSet<Element>();
  const running = new Set<Entry>();
  /** Reference count of running tweens per node, to cap how many nodes move at once. */
  const active = new Map<Element, number>();
  let stopped = false;
  let interacted = options.interactedBefore ?? false;

  const hookOf = (node: Element): string => node.getAttribute("data-motion") ?? "";
  const isDecoration = (node: Element): boolean => node.closest(DECORATION) !== null;
  const tourOpen = (): boolean => doc.querySelector(CUTOUT) !== null;
  const suspended = (): boolean => stopped || doc.hidden || tourOpen();

  const release = (entry: Entry): void => {
    if (entry.done) return;
    entry.done = true;
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = null;
    running.delete(entry);
    for (const node of entry.nodes) {
      const count = (active.get(node) ?? 1) - 1;
      if (count <= 0) active.delete(node);
      else active.set(node, count);
    }
  };

  /** Jump a running tween to its end (clearProps included) and forget it. */
  const finish = (entry: Entry): void => {
    if (entry.done) return;
    try {
      const tween = entry.tween;
      // totalProgress, so a repeating decoration jumps past all of its repeats, not just the current one.
      if (tween) {
        if (typeof tween.totalProgress === "function") tween.totalProgress(1);
        else tween.progress(1);
      }
    } catch {
      // A tween that cannot finish is dropped; the page already shows its final state once cleared.
    }
    release(entry);
  };

  const finishAll = (): void => {
    for (const entry of Array.from(running)) finish(entry);
  };

  /** Keep only nodes that may be tweened and fit under the simultaneous-node caps. */
  const withRoom = (nodes: HTMLElement[], limit: number): HTMLElement[] => {
    const accepted: HTMLElement[] = [];
    const adding = new Set<Element>();
    const contentCount = (): number => {
      let count = 0;
      for (const node of active.keys()) if (!isDecoration(node)) count += 1;
      for (const node of adding) if (!isDecoration(node)) count += 1;
      return count;
    };
    for (const node of nodes) {
      if (accepted.length >= limit) break;
      if (!isTweenable(node)) continue;
      if (active.has(node) || adding.has(node)) {
        accepted.push(node);
        continue;
      }
      if (active.size + adding.size >= MAX_TOTAL_TWEENS) break;
      if (!isDecoration(node) && contentCount() >= MAX_CONTENT_TWEENS) continue;
      adding.add(node);
      accepted.push(node);
    }
    return accepted;
  };

  type Mode = "enter" | "greet" | "decorate";

  const play = (mode: Mode, targets: unknown, first: TweenVars, second: TweenVars = {}): TweenLike | null => {
    if (suspended()) return null;
    const limit = mode === "decorate" ? Number.POSITIVE_INFINITY : CONTENT_BOUNDS.staggerCount;
    const nodes = withRoom(toElements(targets), limit);
    if (nodes.length === 0) return null;

    const content = mode !== "decorate";
    let end: TweenVars;
    let from: TweenVars | null = null;
    if (mode === "greet") {
      end = cleanVars(first, { opacity: false, clamp: true });
    } else {
      from = cleanVars(first, { opacity: true, clamp: content });
      const rest: TweenVars = {};
      for (const [key, value] of Object.entries(from)) rest[key] = key in REST_VALUES ? REST_VALUES[key] : value;
      end = { ...rest, ...cleanVars(second, { opacity: true, clamp: false }) };
    }

    // Duration, delay and stagger. Content is bounded (rule 9); decorations keep what the recipe asked.
    const delay = seconds(end.delay, 0);
    const keyframeLength = mode === "greet" ? keyframesLength(end.keyframes) : null;
    let duration = seconds(end.duration, keyframeLength ?? (content ? 0.3 : 0.5));
    if (content) duration = Math.min(duration, CONTENT_BOUNDS.duration);
    if (keyframeLength === null || end.duration !== undefined) end.duration = duration;
    if (content && typeof end.stagger === "number" && nodes.length > 1) {
      const room = Math.max(0, CONTENT_BOUNDS.scene - duration - delay) / (nodes.length - 1);
      end.stagger = Math.max(0, Math.min(end.stagger, room));
    }
    // Only decorations may repeat, and never forever: content motion is one bounded pass (rule 9).
    if ("repeat" in end) {
      if (mode === "decorate") end.repeat = repeatCount(end.repeat);
      else delete end.repeat;
    }
    if (mode !== "decorate") end.clearProps = CLEAR_PROPS;
    // A keyframes tween does not pass clearProps on to its legs: the last leg carries it, so a greet ends at rest.
    if (mode === "greet" && Array.isArray(end.keyframes) && end.keyframes.length > 0) {
      const frames = [...end.keyframes];
      const last = frames[frames.length - 1];
      frames[frames.length - 1] = { ...(isRecord(last) ? last : {}), clearProps: CLEAR_PROPS };
      end.keyframes = frames;
    }

    const entry: Entry = { tween: null, nodes, timer: null, done: false };
    const userComplete = typeof end.onComplete === "function" ? (end.onComplete as () => void) : null;
    // A decoration's own clearProps is applied on completion through the tweener: GSAP skips its built-in
    // clearProps when a yoyo ends back at the start values, which would leave the folded CSS transform inline.
    const decorationClear = mode === "decorate" && typeof end.clearProps === "string" ? end.clearProps : null;
    if (decorationClear !== null) delete end.clearProps;
    end.onComplete = () => {
      release(entry);
      if (decorationClear !== null) {
        try {
          // Render the clear now: a zero-duration set under a paused or mid-render parent is otherwise deferred.
          tweener.set(nodes, { clearProps: decorationClear, immediateRender: true, lazy: false });
        } catch {
          // The decoration already shows its rest pose.
        }
      }
      userComplete?.();
    };
    for (const node of nodes) active.set(node, (active.get(node) ?? 0) + 1);

    try {
      entry.tween = from === null ? tweener.to(nodes, end) : tweener.fromTo(nodes, from, end);
    } catch (error) {
      release(entry);
      throw error;
    }
    if (entry.done) return entry.tween;
    running.add(entry);
    // Fail-safe (rule 3): an entrance that has not ended 500 ms after its due end is forced to its end state.
    const due = delay + duration * (1 + repeatCount(end.repeat)) + staggerSpan(end.stagger, nodes.length);
    entry.timer = setTimeout(() => {
      entry.timer = null;
      finish(entry);
    }, Math.ceil(due * 1000) + FAILSAFE_MS);
    return entry.tween;
  };

  const overlaysIn = (scope: Element): HTMLElement[] => {
    const found = Array.from(scope.querySelectorAll<HTMLElement>(OVERLAY));
    if (scope.matches(OVERLAY)) found.unshift(scope as HTMLElement);
    return found;
  };

  const clearOverlays = (scope: Element = root): void => {
    for (const overlay of overlaysIn(scope)) overlay.replaceChildren();
  };

  const api: SceneApi = {
    enter: (targets, from, to) => play("enter", targets, from, to),
    greet: (targets, vars) => play("greet", targets, vars),
    decorate: (targets, from, to) => play("decorate", targets, from, to),
    overlays: (scope = root) => overlaysIn(scope),
    clearOverlays,
    canTween: (node) => isTweenable(node),
  };

  /** Rule 3: a recipe that throws never stops the next one and never breaks the page. */
  const guarded = (fn: () => void): void => {
    try {
      fn();
    } catch {
      // Motion is progressive enhancement: the page is already in its final state.
    }
  };

  // Present nodes: remember them all; greet only early and before any interaction.
  const editing = (): boolean => {
    const focused = doc.activeElement;
    return focused !== null && focused !== doc.body && focused.matches(`${FIELDS}, [contenteditable]`);
  };
  const canGreet = !interacted && startedAt <= GREET_WINDOW_MS && !doc.hidden && !editing();
  for (const node of Array.from(root.querySelectorAll<HTMLElement>(HOOK))) {
    seen.add(node);
    if (!canGreet || !isReady(node)) continue;
    for (const recipe of byHook.get(hookOf(node)) ?? []) {
      const present = recipe.present;
      if (present) guarded(() => present(node, api));
    }
  }

  const collectInserted = (records: MutationRecord[]): { batch: HTMLElement[]; cutout: boolean } => {
    const batch = new Set<HTMLElement>();
    let cutout = false;
    for (const record of records) {
      if (record.type !== "childList") continue;
      for (const added of Array.from(record.addedNodes)) {
        if (added.nodeType !== 1) continue;
        const element = added as Element;
        if (element.matches(CUTOUT) || element.querySelector(CUTOUT)) cutout = true;
        if (!element.isConnected) continue;
        const hooked = Array.from(element.querySelectorAll<HTMLElement>(HOOK));
        if (element.matches(HOOK)) hooked.unshift(element as HTMLElement);
        for (const node of hooked) {
          if (seen.has(node)) continue;
          seen.add(node);
          // Streamed server HTML awaiting hydration is already at rest: leave it alone.
          if (isReady(node)) batch.add(node);
        }
      }
    }
    const ordered = Array.from(batch).sort((a, b) =>
      a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    return { batch: ordered, cutout };
  };

  const runInserted = (batch: HTMLElement[]): void => {
    const members = new Set(batch);
    /** Whether a node's own handlers were allowed to run (outer nodes come first). */
    const allowedNodes = new Map<Element, boolean>();
    for (const node of batch) {
      let outer: HTMLElement | null = node.parentElement;
      while (outer && !members.has(outer)) outer = outer.parentElement;
      let allowed = true;
      if (outer) {
        const outerRecipes = byHook.get(hookOf(outer)) ?? [];
        allowed =
          allowedNodes.get(outer) === true && outerRecipes.some((recipe) => recipe.nested?.includes(hookOf(node)));
      }
      allowedNodes.set(node, allowed);
      if (!allowed) continue;
      for (const recipe of byHook.get(hookOf(node)) ?? []) {
        const inserted = recipe.inserted;
        if (inserted) guarded(() => inserted(node, api));
      }
    }
  };

  const runAttributes = (records: MutationRecord[]): void => {
    for (const record of records) {
      if (record.type !== "attributes" || !record.attributeName) continue;
      const target = record.target as HTMLElement;
      if (!target.isConnected) continue;
      const name = record.attributeName;
      const value = target.getAttribute(name);
      const oldValue = record.oldValue;
      if (value === oldValue) continue;
      const host = target.closest<HTMLElement>(HOOK);
      if (!host) continue;
      for (const recipe of byHook.get(hookOf(host)) ?? []) {
        const attribute = recipe.attribute;
        if (attribute) guarded(() => attribute(host, api, { name, value, oldValue, target }));
      }
    }
  };

  const onMutations = (records: MutationRecord[]): void => {
    if (stopped) return;
    const { batch, cutout } = collectInserted(records);
    // The tour cut-out measures resting rects: whatever runs finishes now, and nothing new starts.
    if (cutout || tourOpen()) finishAll();
    if (suspended()) return;
    runInserted(batch);
    runAttributes(records);
  };

  const observer = new MutationObserver(contextSafe(onMutations));
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [...OBSERVED_ATTRIBUTES],
    attributeOldValue: true,
  });
  // The cut-out lives on document.body; watch it through the same observer when root is narrower.
  if (root !== doc.body) observer.observe(doc.body, { childList: true, subtree: true });

  // Rule 6: the learner wins. Passive capture listeners only finish tweens; they never read the key,
  // prevent default or stop propagation, so IME composition, Enter and roving focus are untouched.
  const onInteraction = (): void => {
    interacted = true;
    finishAll();
  };
  const listenerOptions = { capture: true, passive: true } as const;
  doc.addEventListener("pointerdown", onInteraction, listenerOptions);
  doc.addEventListener("keydown", onInteraction, listenerOptions);

  return () => {
    if (stopped) return;
    observer.disconnect();
    doc.removeEventListener("pointerdown", onInteraction, listenerOptions);
    doc.removeEventListener("keydown", onInteraction, listenerOptions);
    // Land on the final state first, then kill: a reverted page never keeps a half-moved node.
    for (const entry of Array.from(running)) {
      finish(entry);
      try {
        entry.tween?.kill();
      } catch {
        // already gone
      }
    }
    stopped = true;
    clearOverlays();
  };
}
