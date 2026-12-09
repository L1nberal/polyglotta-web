"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PIN_QUERY } from "./demo-motion";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Scroll distance the pinned scene lasts, in px (UI-SPEC Scene 3). */
const PIN_DISTANCE = 1500;

/** Pivot of the three CardFan cards in SVG user units (the fan's own transform origin). */
const FAN_ORIGIN = "96 72";

function all(root: ParentNode, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

/**
 * Pinned "How it works" scene (D-22), desktop only. Loaded only through next/dynamic with
 * ssr:false (D-15). From 1024 x 640 with motion allowed, the section pins while the visitor
 * scrolls and a scrubbed timeline plays paste, pick and study on the aria-hidden stage beside
 * the three steps; the steps themselves never move or dim. The wrapper has its natural height and
 * pins when its centre reaches the viewport's centre ("center center"), so the page flow before
 * and after it has no empty band (G-06-3 M7). The pin is created only if the section is still
 * below the top of the viewport and the pin point is still ahead when this module starts, so a
 * reader who is already past it is never jumped. Everything lives in one gsap.matchMedia branch: dropping
 * below the breakpoint or turning on reduced motion reverts the pin, `data-how-mode` and every
 * inline style, and the static cards come back (D-08). Only transforms and opacity are animated.
 */
export default function HowSceneMotion() {
  useGSAP((_context, contextSafe) => {
    const section = document.querySelector<HTMLElement>("[data-how-section]");
    const pin = section?.querySelector<HTMLElement>("[data-how-pin]");
    if (!section || !pin || !contextSafe) return;
    const safe = contextSafe;

    const mm = gsap.matchMedia();

    mm.add(PIN_QUERY, () => {
      // Never jump a reader who is already at or past the section, nor one whose pin point (the
      // wrapper's centre at the viewport's centre) is already behind them: either would snap the
      // content into the middle of the screen.
      if (section.getBoundingClientRect().top <= 0) return;
      const wrapper = pin.getBoundingClientRect();
      if (wrapper.height > 0 && wrapper.top + wrapper.height / 2 <= window.innerHeight / 2) return;

      const scene = (name: string) => section.querySelector<HTMLElement>(`[data-how-scene="${name}"]`);
      const paste = scene("paste");
      const pick = scene("pick");
      const study = scene("study");
      if (!paste || !pick || !study) return;

      const part = (root: HTMLElement, name: string) => all(root, `[data-how-part="${name}"]`);
      const [sheet] = part(paste, "sheet");
      const [chip] = part(paste, "chip");
      const bars = part(paste, "bar");
      const bubbles = part(pick, "bubble");
      const rings = part(pick, "ring");
      const checks = part(pick, "check");
      const cards = all(study, "[data-fan-card]");
      const [flip] = part(study, "flip");
      const [flipFront] = part(study, "flip-front");
      const dots = part(study, "dot-lit");
      const active = all(section, "[data-how-active]");
      const progress = section.querySelector<HTMLElement>("[data-how-progress]");
      if (!sheet || !chip || !flip || !flipFront || !progress || active.length < 3) return;

      section.dataset.howMode = "pinned";

      // Start states: scenes 2 and 3 wait off stage, steps 2 and 3 are not highlighted yet.
      gsap.set([pick, study], { opacity: 0 });
      gsap.set(pick, { y: 32 });
      gsap.set(study, { y: 32 });
      gsap.set(active, { opacity: (index: number) => (index === 0 ? 1 : 0) });
      gsap.set(progress, { scaleY: 0 });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: pin,
          pin: true,
          start: "center center",
          end: `+=${PIN_DISTANCE}`,
          scrub: 0.6,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // paste (0 - 0.8): step 1
      tl.addLabel("paste", 0)
        .fromTo(sheet, { y: 48 }, { y: 0, duration: 0.8 }, "paste")
        .fromTo(chip, { rotation: -12 }, { rotation: 0, duration: 0.8 }, "paste")
        .fromTo(bars, { scaleX: 0 }, { scaleX: 1, duration: 0.5, stagger: 0.1 }, "paste")
        .to(progress, { scaleY: 0.33, duration: 0.8 }, "paste");

      // 0.85 - 1.15: scene 1 out, scene 2 in, highlight crosses to step 2
      tl.to(paste, { opacity: 0, y: -32, duration: 0.3 }, 0.85)
        .to(pick, { opacity: 1, y: 0, duration: 0.3 }, 0.85)
        .to(active[0]!, { opacity: 0, duration: 0.3 }, 0.85)
        .to(active[1]!, { opacity: 1, duration: 0.3 }, 0.85);

      // pick (1.15 - 1.85): step 2
      tl.addLabel("pick", 1.15)
        .fromTo(bubbles, { scale: 0.4 }, { scale: 1, duration: 0.4, stagger: 0.06 }, "pick")
        .fromTo(rings, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25 }, "pick+=0.45")
        .fromTo(checks, { scale: 0 }, { scale: 1, duration: 0.25 }, "pick+=0.5")
        .to(bubbles, { x: 16, y: -16, duration: 0.5 }, "pick+=0.2")
        .to(progress, { scaleY: 0.66, duration: 0.7 }, "pick");

      // 1.85 - 2.15: scene 2 out, scene 3 in, highlight to step 3
      tl.to(pick, { opacity: 0, y: -32, duration: 0.3 }, 1.85)
        .to(study, { opacity: 1, y: 0, duration: 0.3 }, 1.85)
        .to(active[1]!, { opacity: 0, duration: 0.3 }, 1.85)
        .to(active[2]!, { opacity: 1, duration: 0.3 }, 1.85);

      // study (2.15 - 3.0): step 3
      const rotations = [-10, 0, 10];
      const offsets = [-64, 0, 64];
      tl.addLabel("study", 2.15)
        .fromTo(
          cards,
          { rotation: 0, x: 0, svgOrigin: FAN_ORIGIN },
          { rotation: (index: number) => rotations[index] ?? 0, x: (index: number) => offsets[index] ?? 0, duration: 0.5 },
          "study",
        )
        .fromTo(flip, { scaleX: 1 }, { scaleX: 0, duration: 0.2 }, "study+=0.45")
        .set(flipFront, { opacity: 0 }, "study+=0.65")
        .to(flip, { scaleX: 1, duration: 0.2 }, "study+=0.65")
        .fromTo(dots, { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.2, stagger: 0.15 }, "study+=0.2")
        .to(progress, { scaleY: 1, duration: 0.85 }, "study");

      // The pin adds a spacer: let every trigger below it measure it, then once more when the
      // web font changes the text metrics.
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      if (typeof document.fonts?.ready?.then === "function") {
        void document.fonts.ready.then(safe(() => ScrollTrigger.refresh()));
      }

      return () => {
        delete section.dataset.howMode;
      };
    });

    return () => mm.revert();
  });

  return null;
}
