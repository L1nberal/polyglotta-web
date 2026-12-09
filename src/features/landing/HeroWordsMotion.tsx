"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { MOTION_OK_QUERY } from "./demo-motion";
import { HERO_ENTRANCE_EVENT, HERO_HOP_LATE_MS } from "./hero-words";

gsap.registerPlugin(useGSAP);

/** M2 lift (UI-SPEC G-06-3.4): every unit rises, tilts and grows, power2.out. */
const LIFT_Y = -22;
const LIFT_SCALE = 1.12;
const LIFT_DURATION = 0.28;
/** M2 settle back to rest; it starts when the first lift ends. */
const SETTLE_DURATION = 1.15;
const LETTER_EASE = "elastic.out(1, 0.4)";
const WORD_EASE = "back.out(2.2)";
/** Letters share at most 0.9s of stagger in total; Vietnamese words step 0.09s each. */
const LETTER_STEP_MAX = 0.03;
const LETTER_STAGGER_TOTAL = 0.9;
const WORD_STEP = 0.09;

/** Alternating tilt of letter i: -4, 6, -8, 4, -6, 8, ... degrees. */
const liftRotation = (i: number) => (i % 2 ? 1 : -1) * (4 + (i % 3) * 2);

/**
 * Vietnamese bounces whole words (100 to 130px wide at the Display size), not 20px
 * letters, so the letter lift's 12% growth and 8 degree tilt would push two neighbouring
 * words across the single space between them and the line would read "Biếnnhữnggì"
 * mid-bounce (G-06-3 follow-up #5). Words keep the same rise (y -22) and settle, with a
 * 3% growth and a -2, 3, -4, 2, ... degree tilt, so each word edge moves at most about
 * 3px and the space between words stays visible through the whole entrance.
 */
const WORD_LIFT_SCALE = 1.03;
const wordLiftRotation = (i: number) => (i % 2 ? 1 : -1) * (2 + (i % 3));

/**
 * Chinese characters fill their whole em box and sit with no space between them, so the
 * letter lift's growth and tilt made neighbours' strokes collide mid-bounce ("读到的"
 * overlapping). Han characters keep the same rise and settle with no growth and a -2,
 * 2.5, -3, ... degree tilt, which moves a glyph edge about 1px.
 */
const HAN = /\p{Script=Han}/u;
const HAN_LIFT_SCALE = 1;
const hanLiftRotation = (i: number) => (i % 2 ? 1 : -1) * (2 + (i % 3) * 0.5);

/** Bubble pop (scale 0.8 to 1) and float (y 0 to -8, four yoyo legs), UI-SPEC Scene 4. */
const BUBBLE_POP_FROM = 0.8;
const BUBBLE_POP_DURATION = 0.5;
const BUBBLE_STAGGER = 0.08;
const BUBBLE_FLOAT_DISTANCE = -8;
const BUBBLE_FLOAT_DURATION = 0.9;
const BUBBLE_FLOAT_REPEATS = 3;

/**
 * Hero headline letter bounce (D-37 M2, D-22, D-15). Loaded only through
 * next/dynamic with ssr:false after hydration, so GSAP never ships in the initial JS.
 *
 * The server markup is already the finished heading: English and Chinese words hold
 * one [data-hero-char] span per code point, Vietnamese words are whole
 * [data-hero-word] spans. This module bounces those units once and renders nothing.
 * It animates transforms only (y, rotation, scale), so the heading is complete at
 * first paint and LCP does not wait for it. Everything lives inside
 * gsap.matchMedia(): reduced motion creates nothing, and a module that starts more
 * than HERO_HOP_LATE_MS after navigation skips the bounce instead of animating a
 * heading the visitor has long since read. The tagline, the calls to action and the
 * nav are never selected.
 *
 * Entrance handshake (G-06-3 node budget): when the bounce completes or is skipped,
 * the h1 gets data-entrance="done" and HERO_ENTRANCE_EVENT is dispatched on window
 * once, which releases the demo loop (and the marquee and mascot of later plans).
 *
 * The hero's word bubbles ([data-hero-bubble]) pop and float in the same branch,
 * independent of the late rule.
 */
export default function HeroWordsMotion() {
  useGSAP(() => {
    const firstWord = document.querySelector<HTMLElement>("[data-hero-word]");
    const h1 = firstWord?.closest<HTMLElement>("h1") ?? null;
    const chars = h1 ? Array.from(h1.querySelectorAll<HTMLElement>("[data-hero-char]")) : [];
    const letters = chars.length > 0;
    const han = letters && chars.some((char) => HAN.test(char.textContent ?? ""));
    const units = letters
      ? chars
      : h1
        ? Array.from(h1.querySelectorAll<HTMLElement>("[data-hero-word]"))
        : [];
    const bubbles = Array.from(document.querySelectorAll<HTMLElement>("[data-hero-bubble]"));
    if (units.length === 0 && bubbles.length === 0) return;

    const mm = gsap.matchMedia();

    mm.add(MOTION_OK_QUERY, (_context, contextSafe) => {
      const safe = (fn: () => void) => (contextSafe ? (contextSafe(fn) as () => void) : fn);

      // Signals the end of the entrance exactly once per heading.
      const markDone = safe(() => {
        if (!h1 || h1.dataset.entrance === "done") return;
        h1.dataset.entrance = "done";
        window.dispatchEvent(new Event(HERO_ENTRANCE_EVENT));
      });

      if (units.length > 0 && performance.now() <= HERO_HOP_LATE_MS) {
        const step = letters ? Math.min(LETTER_STEP_MAX, LETTER_STAGGER_TOTAL / units.length) : WORD_STEP;
        const tl = gsap.timeline({ onComplete: markDone });
        tl.to(units, {
          y: LIFT_Y,
          rotation: han ? hanLiftRotation : letters ? liftRotation : wordLiftRotation,
          scale: han ? HAN_LIFT_SCALE : letters ? LIFT_SCALE : WORD_LIFT_SCALE,
          duration: LIFT_DURATION,
          ease: "power2.out",
          stagger: step,
        });
        // Unit i lifts over [i * step, i * step + 0.28] and settles from 0.28 + i * step.
        tl.to(
          units,
          {
            y: 0,
            rotation: 0,
            scale: 1,
            duration: SETTLE_DURATION,
            ease: letters ? LETTER_EASE : WORD_EASE,
            stagger: step,
            clearProps: "transform",
          },
          LIFT_DURATION,
        );
      } else {
        markDone();
      }

      // The bubbles are decorative and independent of the late rule: they pop in once
      // and float a few times, then rest. The tweens target the inner [data-hero-bubble]
      // element (never the data-parallax wrapper, so they cannot fight the scroll scene)
      // and animate transforms only. Everything ends in about 4.5s, inside the 5s of
      // WCAG 2.2.2, so nothing here needs a pause control.
      if (bubbles.length > 0) {
        const bubbleTl = gsap.timeline();
        bubbleTl.from(bubbles, {
          scale: BUBBLE_POP_FROM,
          duration: BUBBLE_POP_DURATION,
          ease: "back.out(2)",
          stagger: BUBBLE_STAGGER,
        });
        bubbleTl.to(bubbles, {
          y: BUBBLE_FLOAT_DISTANCE,
          duration: BUBBLE_FLOAT_DURATION,
          ease: "sine.inOut",
          repeat: BUBBLE_FLOAT_REPEATS,
          yoyo: true,
          clearProps: "transform",
        });
      }
    });

    return () => mm.revert();
  });

  return null;
}
