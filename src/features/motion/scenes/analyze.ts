/**
 * Analyze recipes (D-25, D-22, UI-SPEC Scene 8, scenes A1-A5). No GSAP import, not even a type import:
 * the engine hands in the SceneApi. Nothing here hides content: every entrance is a fromTo that ends
 * at rest, and the only things drawn are aria-hidden decorations (bubbles, check icons, A3 rects).
 */
import { CLEAR_PROPS } from "../motion-queries";
import type { SceneApi, SceneRecipe, TweenLike } from "../observe-scenes";

/** Word rows that slide in after a scan; the rest of a long list just appears (12 per stagger). */
const ENTERING_ROWS = 12;

/** A3: passage words highlighted, most buttons looked at, and rects drawn (a word can wrap). */
const HIGHLIGHT_WORDS = 24;
const HIGHLIGHT_SCAN = 120;
const HIGHLIGHT_RECTS = 40;
/** A3 timing in seconds: a rect grows for 0.2, then fades for 0.35 (0.55 in all); the scene ends by 1.4. */
const GROW = 0.2;
const FADE = 0.35;
const STAGGER = 0.035;
const SCENE = 1.4;
/** A3 safety net: whatever happens, the overlay is empty this long after the scene started. */
const HIGHLIGHT_BACKSTOP_MS = 1500;

/** The learner acting, scrolling, resizing or leaving the tab ends the highlight at once. */
const CANCEL_DOC_EVENTS = ["pointerdown", "keydown", "scroll", "visibilitychange"] as const;

/** Line boxes (one per wrapped line) of the first words that are on screen, read before any write. */
function visibleLineBoxes(host: Element): DOMRect[] {
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  const boxes: DOMRect[] = [];
  const buttons = Array.from(host.querySelectorAll<HTMLElement>("button[data-entry-id]")).slice(0, HIGHLIGHT_SCAN);
  let words = 0;
  for (const button of buttons) {
    const lines = Array.from(button.getClientRects()).filter(
      (box) => box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < viewH && box.right > 0 && box.left < viewW,
    );
    if (lines.length === 0) continue;
    boxes.push(...lines);
    words += 1;
    if (words >= HIGHLIGHT_WORDS || boxes.length >= HIGHLIGHT_RECTS) break;
  }
  return boxes.slice(0, HIGHLIGHT_RECTS);
}

/** A3: one indigo (bg-primary/20) rect per line box on the passage overlay; grows, fades, is removed. Never touches the words. */
function highlightWords(result: HTMLElement, api: SceneApi): void {
  const overlay = api.overlays(result)[0];
  const host = overlay?.parentElement;
  if (!overlay || !host) return;

  const origin = overlay.getBoundingClientRect();
  const boxes = visibleLineBoxes(host);
  if (boxes.length === 0) return;

  const rects = boxes.map((box) => {
    const rect = document.createElement("div");
    rect.setAttribute("aria-hidden", "true");
    // opacity-0 at rest: a rect the engine does not tween (caps) never shows at full size.
    rect.className = "absolute rounded-sm bg-primary/20 opacity-0";
    rect.style.left = `${box.left - origin.left}px`;
    rect.style.top = `${box.top - origin.top}px`;
    rect.style.width = `${box.width}px`;
    rect.style.height = `${box.height}px`;
    return rect;
  });
  overlay.append(...rects);

  const doc = overlay.ownerDocument;
  const tweens: TweenLike[] = [];
  const listenerOptions = { capture: true, passive: true } as const;
  let ended = false;
  let backstop: ReturnType<typeof setTimeout> | null = null;
  function cancel(): void {
    end(true);
  }
  function end(finishTweens: boolean): void {
    if (ended) return;
    ended = true;
    if (backstop !== null) clearTimeout(backstop);
    for (const name of CANCEL_DOC_EVENTS) doc.removeEventListener(name, cancel, listenerOptions);
    window.removeEventListener("resize", cancel);
    if (finishTweens) {
      for (const tween of tweens) {
        try {
          tween.progress(1);
          tween.kill();
        } catch {
          // already gone
        }
      }
    }
    api.clearOverlays(overlay);
  }
  for (const name of CANCEL_DOC_EVENTS) doc.addEventListener(name, cancel, listenerOptions);
  window.addEventListener("resize", cancel);
  backstop = setTimeout(() => end(true), HIGHLIGHT_BACKSTOP_MS);

  // The whole scene, stagger included, ends within SCENE seconds however many line boxes there are.
  const stagger = rects.length > 1 ? Math.min(STAGGER, (SCENE - GROW - FADE) / (rects.length - 1)) : 0;
  const grow = api.decorate(rects, { scaleX: 0, transformOrigin: "left center" }, { duration: GROW, ease: "power2.out", stagger });
  const fade = grow
    ? api.decorate(rects, { opacity: 1 }, { opacity: 0, duration: FADE, delay: GROW, ease: "none", stagger, onComplete: () => end(false) })
    : null;
  if (grow) tweens.push(grow);
  if (fade) tweens.push(fade);
  // Suspended (hidden tab, tour open) or nothing accepted: draw nothing.
  if (!grow || !fade) end(true);
}

/** Pop an aria-hidden decoration in from a small scale; ends at rest with no inline transform. */
const pop = (api: SceneApi, targets: unknown, from: Record<string, unknown>, to: Record<string, unknown>): void => {
  api.decorate(targets, from, { ...to, clearProps: CLEAR_PROPS });
};

const bubbleGreet = (node: HTMLElement, api: SceneApi): void =>
  pop(api, Array.from(node.children), { scale: 0.8 }, { duration: 0.4, ease: "back.out(2)", stagger: 0.08 });

export const ANALYZE_RECIPES: readonly SceneRecipe[] = [
  {
    // A2 Result entrance: a new scan or a new video part inserts the result.
    id: "A2",
    hook: "result",
    inserted(result, api) {
      // The passage card comes in from below; the Words card, the result heading and
      // "Scan new text" stay still (the Words card holds the tour's data-tour hook).
      const panel = result.querySelector<HTMLElement>('[data-motion="result-panel"]');
      if (panel) api.enter(panel, { y: 24, opacity: 0 }, { duration: 0.4, ease: "power2.out" });

      const rows = Array.from(
        result.querySelectorAll<HTMLElement>('[data-tour="words"] [data-motion="word-row"]'),
      ).slice(0, ENTERING_ROWS);
      if (rows.length > 0) api.enter(rows, { y: 12, opacity: 0 }, { duration: 0.25, stagger: 0.03 });
    },
  },
  {
    // A3 Word highlight reveal: once per result, right after A2.
    id: "A3",
    hook: "result",
    inserted: highlightWords,
  },
  {
    // A1 Analyze idle: the decorative bubbles beside the title pop once (greet window or inserted).
    id: "A1",
    hook: "analyze-art",
    present: bubbleGreet,
    inserted: bubbleGreet,
  },
  {
    // A4 Selection feedback: a word row's check pops when its button becomes pressed. The hook is
    // the row, because the engine reports a change on the closest hooked ancestor of the button.
    id: "A4",
    hook: "word-row",
    attribute(row, api, change) {
      if (change.name !== "aria-pressed" || change.value !== "true" || change.target.tagName !== "BUTTON") return;
      const check = row.querySelector<HTMLElement>('[data-motion="row-check"]');
      if (check) pop(api, check, { scale: 0.5 }, { duration: 0.25, ease: "back.out(3)" });
    },
  },
  {
    // A5 Save success: the check beside the status text; the status text itself never moves.
    id: "A5",
    hook: "save-check",
    inserted: (check, api) => pop(api, check, { scale: 0.3, rotation: -30 }, { duration: 0.3, ease: "back.out(3)" }),
  },
];
