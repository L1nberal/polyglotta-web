"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { MOTION_OK_QUERY, PIN_QUERY, REVEAL_START } from "./demo-motion";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

/** Where a section heading starts its one-time reveal (UI-SPEC G-06-3.4 M5). */
const HEADING_START = "top 88%";

/**
 * Scroll reveals for the landing page (D-22 Scene 5, D-37 M5 and M8). Loaded only through
 * next/dynamic with ssr:false (D-15). This is the only module that loads SplitText.
 *
 * Cards (M8): the How it works steps and feature cards tilt in once. The start state is set by
 * gsap.set inside the motion branch, never by a CSS opacity-0, so crawlers and no-JS visitors
 * always see the content. Only elements that are still below the viewport get it (nothing on
 * screen ever flashes), and only those are tweened to rest when they scroll in. While the pin
 * query matches, the three How it works cards are left alone, whether or not the pin was created
 * and in either module load order, so no card can be stranded at opacity 0 inside the pinned scene.
 *
 * Headings (M5): every `[data-split-heading]` that is still below the viewport when this module
 * starts, except the one inside the pinned How it works scene, is split (words for Vietnamese,
 * characters for English and Chinese), hidden by GSAP, sprung in once at "top 88%" and then reverted
 * to the plain server text. A heading that is already on screen, past or late is never touched.
 *
 * Under reduced motion nothing is created (D-08). Crossing a breakpoint reverts the presets and
 * splits before the setup runs again.
 */
export default function SectionReveals() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add({ motion: MOTION_OK_QUERY, pin: PIN_QUERY }, (context, contextSafe) => {
      const conditions = context.conditions as { motion?: boolean; pin?: boolean } | undefined;
      if (!conditions?.motion || !contextSafe) return;
      const safe = contextSafe;

      const how = document.querySelector("[data-how-section]");
      const viewportHeight = window.innerHeight;
      const recorded = new Set<Element>();
      for (const element of Array.from(document.querySelectorAll("[data-reveal]"))) {
        if (conditions.pin && how?.contains(element)) continue;
        if (element.getBoundingClientRect().top < viewportHeight) continue;
        recorded.add(element);
      }
      if (recorded.size > 0) {
        gsap.set(Array.from(recorded), {
          opacity: 0,
          y: 32,
          scale: 0.96,
          rotation: (index: number) => (index % 2 ? 1 : -1) * 2.5,
        });
      }

      // contextSafe keeps the tweens created later inside this matchMedia context, so a
      // breakpoint change or unmount reverts them with the presets.
      const onEnter = safe((elements: Element[]) => {
        const entering = elements.filter((element) => recorded.delete(element));
        if (entering.length === 0) return;
        gsap.to(entering, {
          opacity: 1,
          y: 0,
          scale: 1,
          rotation: 0,
          duration: 0.6,
          ease: "back.out(1.4)",
          stagger: 0.12,
          clearProps: "transform,opacity",
        });
      }) as (elements: Element[]) => void;

      ScrollTrigger.batch("[data-reveal]", { start: REVEAL_START, once: true, onEnter });

      // Section headings: split only what is still below the fold, reveal once, revert to text.
      const vietnamese = document.documentElement.lang.toLowerCase().startsWith("vi");
      const splits: SplitText[] = [];
      for (const heading of Array.from(document.querySelectorAll<HTMLElement>("[data-split-heading]"))) {
        if (heading.closest("[data-how-pin]")) continue;
        if (heading.getBoundingClientRect().top < viewportHeight) continue;

        const split = SplitText.create(heading, {
          type: vietnamese ? "words" : "words,chars",
          aria: "auto",
          tag: "span",
          wordsClass: "inline-block",
          charsClass: "inline-block",
        });
        splits.push(split);
        const pieces = vietnamese ? split.words : split.chars;
        gsap.set(pieces, { opacity: 0, y: 40, rotation: (index: number) => (index % 2 ? 1 : -1) * 6 });

        const reveal = safe(() => {
          gsap.to(pieces, {
            opacity: 1,
            y: 0,
            rotation: 0,
            duration: 1.15,
            ease: vietnamese ? "back.out(2.2)" : "elastic.out(1, 0.45)",
            stagger: vietnamese ? 0.08 : 0.03,
            clearProps: "transform,opacity",
            onComplete: () => split.revert(),
          });
        }) as () => void;
        ScrollTrigger.create({ trigger: heading, start: HEADING_START, once: true, onEnter: reveal });
      }

      // A split that has not finished (breakpoint change, reduced motion, unmount) is plain text again.
      return () => {
        for (const split of splits) split.revert();
      };
    });

    return () => mm.revert();
  });

  return null;
}
