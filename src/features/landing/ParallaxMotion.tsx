"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PARALLAX_QUERY } from "./demo-motion";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Pixels of drift per unit of depth: lower sections drift from +depth to -depth. */
const SECTION_TRAVEL = 80;

/**
 * Scrubbed parallax for the page's lower-section decorative wrappers (D-22, Scene 4). Loaded only
 * through next/dynamic with ssr:false (D-15). Every `[data-parallax]` wrapper is aria-hidden
 * decoration (blobs and word bubbles); headings and body text never carry the attribute. Only
 * large screens with motion allowed get it (PARALLAX_QUERY): below lg or under reduced motion
 * nothing is created and the decorations stay where the server put them. The hero's wrappers are
 * skipped: the pinned hero ride (HeroRideMotion, G-06-3 M4) is their only scroll trigger, so no
 * element answers to two. Lower sections drift from +depth to -depth while their section crosses
 * the viewport. Only `y` is animated.
 */
export default function ParallaxMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(PARALLAX_QUERY, () => {
      const hero = document.querySelector("h1")?.closest("section") ?? null;

      for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-parallax]"))) {
        const depth = Number.parseFloat(element.dataset.parallax ?? "");
        const section = element.closest("section");
        if (!section || !Number.isFinite(depth)) continue;

        // The hero's wrappers belong to the pinned ride.
        if (section === hero) continue;

        gsap.fromTo(
          element,
          { y: depth * SECTION_TRAVEL },
          {
            y: -depth * SECTION_TRAVEL,
            ease: "none",
            scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: true },
          },
        );
      }
    });

    return () => mm.revert();
  });

  return null;
}
