"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { MOTION_OK_QUERY } from "./demo-motion";
import { whenHeroEntranceDone } from "./hero-words";

gsap.registerPlugin(useGSAP);

/** About 50px per second, measured once from one group's width and clamped (UI-SPEC M1). */
const SPEED_PX_PER_S = 50;
const DURATION_MIN = 30;
const DURATION_MAX = 60;

/**
 * Marquee loop (D-37 M1, UI-SPEC G-06-3.4). Loaded only through next/dynamic with ssr:false after
 * hydration, so GSAP never ships in the initial JS (D-15, D-25). Renders nothing.
 *
 * After the headline entrance has finished or been skipped (whenHeroEntranceDone, 3000ms fallback,
 * so the strip never moves together with the bouncing letters), one endless tween moves only the
 * [data-marquee-track] by xPercent -50: the clone group then sits where the first group began, so
 * the loop has no seam, and a percentage of the track never jumps on resize.
 *
 * Pause rules (WCAG 2.2.2): it plays only while none of these holds, and the visitor's Pause wins
 * over every automatic resume:
 * - manual: the demo's Pause button ([data-demo-toggle]) has data-state "paused" (MutationObserver);
 * - no control: that button is missing or still disabled (its HeroDemoMotion chunk has not enabled
 *   it, or failed), so an endless loop never runs without a way to stop it;
 * - hovered: the pointer is over the strip;
 * - hidden: the tab is hidden;
 * - out of view: an IntersectionObserver (no scroll plugin) reports the strip off screen.
 * Everything lives in gsap.matchMedia: reduced motion creates nothing, and a live switch reverts the
 * track to its server position.
 */
export default function MarqueeMotion() {
  useGSAP(() => {
    const strip = document.querySelector<HTMLElement>("[data-marquee]");
    const track = strip?.querySelector<HTMLElement>("[data-marquee-track]") ?? null;
    if (!strip || !track) return;

    const mm = gsap.matchMedia();

    mm.add(MOTION_OK_QUERY, (_context, contextSafe) => {
      const safe = <F extends (...args: never[]) => unknown>(fn: F): F =>
        contextSafe ? (contextSafe(fn) as unknown as F) : fn;
      const toggle = document.querySelector<HTMLElement>("[data-demo-toggle]");

      let loop: gsap.core.Tween | null = null;
      let manual = toggle?.dataset.state === "paused";
      let hovered = false;
      let inView = true;

      const sync = () => {
        if (!loop) return;
        const hidden = document.visibilityState === "hidden";
        const noControl = !toggle || toggle.hasAttribute("disabled");
        if (manual || noControl || hovered || hidden || !inView) loop.pause();
        else loop.resume();
      };

      const stopWaiting = whenHeroEntranceDone(
        safe(() => {
          const duration = gsap.utils.clamp(DURATION_MIN, DURATION_MAX, track.scrollWidth / 2 / SPEED_PX_PER_S);
          loop = gsap.to(track, { xPercent: -50, duration, ease: "none", repeat: -1 });
          sync();
        }),
      );

      const onEnter = safe(() => {
        hovered = true;
        sync();
      });
      const onLeave = safe(() => {
        hovered = false;
        sync();
      });
      const onVisibility = safe(sync);
      strip.addEventListener("pointerenter", onEnter);
      strip.addEventListener("pointerleave", onLeave);
      document.addEventListener("visibilitychange", onVisibility);

      const visibility = new IntersectionObserver(
        safe((entries: IntersectionObserverEntry[]) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          inView = entry.isIntersecting;
          sync();
        }),
      );
      visibility.observe(strip);

      const pauseButton = toggle
        ? new MutationObserver(
            safe(() => {
              manual = toggle.dataset.state === "paused";
              sync();
            }),
          )
        : null;
      if (toggle) pauseButton?.observe(toggle, { attributes: true, attributeFilter: ["data-state", "disabled"] });

      return () => {
        stopWaiting();
        loop = null;
        visibility.disconnect();
        pauseButton?.disconnect();
        strip.removeEventListener("pointerenter", onEnter);
        strip.removeEventListener("pointerleave", onLeave);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    });

    return () => mm.revert();
  });

  return null;
}
