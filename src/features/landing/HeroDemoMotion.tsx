"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  BEATS,
  DEMO_HOLD_START,
  DEMO_REPEAT_DELAY,
  MOTION_OK_QUERY,
  SPARK_DIRECTIONS,
  shouldPlay,
} from "./demo-motion";
import { DEMO_BEAT_EVENT, whenHeroEntranceDone } from "./hero-words";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Hero demo motion (D-01, D-06, D-08). Loaded only through next/dynamic with
 * ssr:false after hydration, so GSAP never ships in the initial JS (D-15).
 *
 * The server markup is the finished frame; this module finds it through the
 * data-demo-* hooks, plays one looping timeline over it and renders nothing.
 * Everything GSAP creates lives inside gsap.matchMedia(), so reduced motion
 * creates nothing and a live OS change reverts to the static frame. The hero
 * heading, tagline and calls to action are never touched.
 *
 * Entrance gate (G-06-3 node budget): the loop plays only after the headline
 * entrance has finished or been skipped (whenHeroEntranceDone, 3000ms fallback), so
 * its nodes never overlap the bouncing letters. Until then the timeline is held,
 * paused, at DEMO_HOLD_START, the finished frame. At its Saved beat the timeline
 * dispatches DEMO_BEAT_EVENT ("saved") on window for the mascot.
 */
export default function HeroDemoMotion() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>("[data-demo-root]");
    if (!root) return;

    const mm = gsap.matchMedia();

    mm.add(MOTION_OK_QUERY, (_context, contextSafe) => {
      const safe = (fn: () => void) => (contextSafe ? (contextSafe(fn) as () => void) : fn);
      const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
      const one = (selector: string) => root.querySelector<HTMLElement>(selector);

      const underlines = all("[data-demo-underline]");
      const wordTexts = all("[data-demo-text]");
      const selected = one("[data-demo-selected]");
      const scanline = one("[data-demo-scanline]");
      const card = one("[data-demo-card]");
      const saved = one("[data-demo-saved]");
      const sparks = all("[data-demo-spark]");
      const toggle = one("[data-demo-toggle]");
      const mock = one("[data-demo-mock]");
      const block = scanline?.parentElement ?? null;
      const passage = block?.querySelector<HTMLElement>(":scope > p") ?? null;

      const scanHeight = () => scanline?.offsetHeight ?? 0;
      const blockHeight = () => block?.offsetHeight ?? 0;

      const tl = gsap.timeline({ repeat: -1, repeatDelay: DEMO_REPEAT_DELAY });
      const b = BEATS;
      // True only around a seek, so a jump never announces a beat the visitor did not watch.
      let suppressBeat = false;

      // 0.0: reset from the static final frame. Placed inside the timeline so every
      // loop restarts from the same state.
      if (passage) tl.set(passage, { opacity: 0, y: 8 }, 0);
      if (underlines.length) tl.set(underlines, { scaleX: 0 }, 0);
      if (selected) tl.set(selected, { opacity: 0, scale: b.selectScaleFrom }, 0);
      if (card) {
        tl.set(
          card,
          { opacity: 0, y: b.cardFromY, rotation: b.cardFromRotation, scale: b.cardFromScale },
          0,
        );
      }
      if (saved) tl.set(saved, { opacity: 0, scale: b.savedScaleFrom }, 0);
      if (sparks.length) tl.set(sparks, { opacity: 0, scale: 0, x: 0, y: 0 }, 0);
      if (scanline) tl.set(scanline, { opacity: 0, y: () => -scanHeight() }, 0);

      // 0.0 - 0.6: passage appears.
      if (passage) {
        tl.to(passage, { opacity: 1, y: 0, duration: b.passageInDuration, ease: "power2.out" }, b.passageIn);
      }

      // 0.8 - 2.4: the scan line sweeps the passage block top to bottom (linear).
      if (scanline) {
        tl.set(scanline, { opacity: 1 }, b.scanStart);
        tl.to(
          scanline,
          {
            y: () => blockHeight() - scanHeight(),
            duration: b.scanDuration,
            ease: "none",
          },
          b.scanStart,
        );
        // 2.4 - 2.8: scan ends.
        tl.to(scanline, { opacity: 0, duration: b.scanFadeDuration }, b.scanFadeStart);
      }

      // 1.2, 1.6, 2.0: each word lights up as the line passes and pops (1 to 1.12 to 1).
      underlines.forEach((underline, index) => {
        const at = b.underlines[index] ?? b.underlines[b.underlines.length - 1];
        tl.to(underline, { scaleX: 1, duration: b.underlineDuration, ease: "power2.out" }, at);
        const text = wordTexts[index];
        if (text) {
          const half = b.popDuration / 2;
          tl.to(text, { scale: b.popScale, duration: half, ease: "power2.out" }, at);
          tl.to(text, { scale: 1, duration: half, ease: "back.out(2)" }, at + half);
        }
      });

      // 3.4 - 3.7: one word is picked; the ring and fill grow in with the opacity.
      if (selected) {
        tl.to(selected, { opacity: 1, duration: b.selectDuration }, b.selectStart);
        tl.to(selected, { scale: 1, duration: b.selectDuration, ease: "back.out(2)" }, b.selectStart);
      }

      // 4.0 - 4.6: flashcard swings in.
      if (card) {
        tl.to(card, { opacity: 1, duration: b.cardDuration, ease: "power2.out" }, b.cardStart);
        tl.to(
          card,
          { y: 0, rotation: 0, scale: 1, duration: b.cardDuration, ease: "back.out(1.6)" },
          b.cardStart,
        );
      }

      // 5.4 - 5.7: Saved badge pops; 5.4 - 6.1: three sparks fly outward and fade.
      if (saved) {
        tl.to(saved, { opacity: 1, duration: b.savedDuration }, b.savedStart);
        tl.to(saved, { scale: 1, duration: b.savedDuration, ease: "back.out(3)" }, b.savedStart);
      }
      // The Saved beat, announced for the mascot's happy expression (M3 trigger).
      tl.call(
        () => {
          if (!suppressBeat) window.dispatchEvent(new CustomEvent(DEMO_BEAT_EVENT, { detail: "saved" }));
        },
        [],
        b.savedStart,
      );
      sparks.forEach((spark, index) => {
        const at = b.savedStart + index * b.sparkStagger;
        const [dx, dy] = SPARK_DIRECTIONS[index % SPARK_DIRECTIONS.length]!;
        const rise = b.sparkDuration / 3;
        tl.to(
          spark,
          {
            x: dx * b.sparkTravel,
            y: dy * b.sparkTravel,
            scale: 1,
            duration: b.sparkDuration,
            ease: "power2.out",
          },
          at,
        );
        tl.to(spark, { opacity: 1, duration: rise, ease: "power1.out" }, at);
        tl.to(spark, { opacity: 0, duration: b.sparkDuration - rise, ease: "power1.in" }, at + rise);
      });

      // 8.0 - 8.5: passage and flashcard fade out; repeatDelay then restarts the loop.
      const fading = [passage, card].filter((el): el is HTMLElement => el !== null);
      if (fading.length) tl.to(fading, { opacity: 0, duration: b.fadeOutDuration }, b.fadeOutStart);

      // Playback inputs. The visitor's choice wins over scroll and visibility; nothing
      // plays before the headline entrance has finished (entered).
      let manual = false;
      let inView = true;
      let entered = false;
      const sync = () => {
        const hidden = document.visibilityState === "hidden";
        if (entered && shouldPlay({ manual, inView, hidden })) tl.play();
        else tl.pause();
      };

      const trigger = ScrollTrigger.create({
        trigger: root,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
          inView = self.isActive;
          sync();
        },
      });
      // A demo that starts off-screen never toggles, so read the initial state.
      inView = trigger.isActive;

      const onVisibility = safe(sync);
      document.addEventListener("visibilitychange", onVisibility);

      let onToggleClick: (() => void) | null = null;
      if (toggle) {
        const labelPause = toggle.dataset.labelPause ?? toggle.getAttribute("aria-label") ?? "";
        const labelPlay = toggle.dataset.labelPlay ?? labelPause;
        toggle.removeAttribute("disabled");
        toggle.classList.remove("invisible");
        onToggleClick = safe(() => {
          manual = !manual;
          toggle.dataset.state = manual ? "paused" : "playing";
          toggle.setAttribute("aria-label", manual ? labelPlay : labelPause);
          sync();
        });
        toggle.addEventListener("click", onToggleClick);
      }

      // Entrance gate: may call back at once when the h1 is already marked done.
      const stopWaiting = whenHeroEntranceDone(
        safe(() => {
          entered = true;
          sync();
        }),
      );
      // Waiting: hold the finished frame. Pausing at a position suppresses callbacks,
      // so the hold fires no beat.
      if (!entered) tl.pause(DEMO_HOLD_START);

      // Late chunk (WR-02): the CSS fail-safe already showed the finished frame. Do not
      // reset it to blank: continue from the hold point, where every element equals it.
      if (mock && getComputedStyle(mock).visibility === "visible") {
        suppressBeat = true;
        tl.seek(DEMO_HOLD_START, false);
        suppressBeat = false;
      }

      sync();
      root.dataset.demoState = "ready";

      return () => {
        stopWaiting();
        document.removeEventListener("visibilitychange", onVisibility);
        if (toggle) {
          if (onToggleClick) toggle.removeEventListener("click", onToggleClick);
          toggle.setAttribute("disabled", "");
          toggle.classList.add("invisible");
          toggle.dataset.state = "playing";
          toggle.setAttribute("aria-label", toggle.dataset.labelPause ?? "");
        }
        delete root.dataset.demoState;
      };
    });

    return () => mm.revert();
  });

  return null;
}
