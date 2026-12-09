"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import {
  startMascot,
  type MascotContextSafe,
  type MascotController,
} from "@/features/illustration/mascot-motion";
import { MOTION_OK_QUERY } from "./demo-motion";
import { DEMO_BEAT_EVENT, whenHeroEntranceDone } from "./hero-words";

gsap.registerPlugin(useGSAP);

/**
 * The hero mascot exists from lg only (`hidden lg:block`), so its life does too: a resize across
 * lg or a live reduced-motion switch reverts or starts it through gsap.matchMedia.
 */
const MASCOT_QUERY = `${MOTION_OK_QUERY} and (min-width: 1024px)`;
const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

/**
 * Hero mascot life (D-37 M3, UI-SPEC G-06-3.4). Loaded only through next/dynamic with ssr:false
 * after hydration, so GSAP never ships in the initial JS (D-15, D-25). Renders nothing.
 *
 * The server markup is the still 112px mascot peeking above the demo card ([data-hero-mascot]).
 * After the headline entrance has finished or been skipped (whenHeroEntranceDone, 3000ms fallback,
 * so its nodes never overlap the bouncing letters), the GSAP-free recipe gives it pointer eyes (fine
 * pointer) or a drift (touch), a blink and breathing. It shows wow while the hero CTA
 * ([data-hero-cta]) is hovered or focus-visible and happy at the demo's Saved beat.
 *
 * Pause rules (WCAG 2.2.2): the idle loops stop while the demo's Pause button is paused (read from
 * its data-state through a MutationObserver; the visitor's pause wins), while that button is
 * missing or still disabled (no control yet, so no endless loop), while the mascot is off screen
 * and while the tab is hidden. The pointer eyes answer the visitor and are exempt.
 * Everything lives in gsap.matchMedia: reduced motion creates nothing, and the cleanup stops the
 * recipe, disconnects the observers and removes every listener.
 */
export default function MascotMotion() {
  useGSAP(() => {
    const wrapper = document.querySelector<HTMLElement>("[data-hero-mascot]");
    const svg = wrapper?.querySelector("svg") ?? null;
    if (!wrapper || !svg) return;

    const mm = gsap.matchMedia();

    mm.add(MASCOT_QUERY, (_context, contextSafe) => {
      const safe = <F extends (...args: never[]) => unknown>(fn: F): F =>
        contextSafe ? (contextSafe(fn) as unknown as F) : fn;
      const cta = document.querySelector<HTMLElement>("[data-hero-cta]");
      const toggle = document.querySelector<HTMLElement>("[data-demo-toggle]");

      let controller: MascotController | null = null;
      let manual = toggle?.dataset.state === "paused";
      let inView = true;
      let hovered = false;
      let focused = false;

      const syncIdle = () => {
        const hidden = document.visibilityState === "hidden";
        const noControl = !toggle || toggle.hasAttribute("disabled");
        controller?.setIdlePaused(manual || noControl || hidden || !inView);
      };
      const syncFace = () => controller?.express(hovered || focused ? "wow" : "idle");

      const onEnter = safe(() => {
        hovered = true;
        syncFace();
      });
      const onLeave = safe(() => {
        hovered = false;
        syncFace();
      });
      const onFocus = safe(() => {
        let visible = true;
        try {
          visible = cta?.matches(":focus-visible") ?? false;
        } catch {
          // A browser without :focus-visible treats every focus as visible.
        }
        if (!visible) return;
        focused = true;
        syncFace();
      });
      const onBlur = safe(() => {
        if (!focused) return;
        focused = false;
        syncFace();
      });
      const onBeat = safe((event: Event) => {
        if ((event as CustomEvent<unknown>).detail === "saved") controller?.express("happy");
      });
      const onVisibility = safe(syncIdle);

      const stopWaiting = whenHeroEntranceDone(
        safe(() => {
          controller = startMascot(gsap, svg, {
            pointer: window.matchMedia(FINE_POINTER_QUERY).matches,
            contextSafe: contextSafe as unknown as MascotContextSafe | undefined,
          });
          syncIdle();
        }),
      );

      cta?.addEventListener("pointerenter", onEnter);
      cta?.addEventListener("pointerleave", onLeave);
      cta?.addEventListener("focus", onFocus);
      cta?.addEventListener("blur", onBlur);
      window.addEventListener(DEMO_BEAT_EVENT, onBeat);
      document.addEventListener("visibilitychange", onVisibility);

      const visibility = new IntersectionObserver(
        safe((entries: IntersectionObserverEntry[]) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          inView = entry.isIntersecting;
          syncIdle();
        }),
      );
      visibility.observe(wrapper);

      const pauseButton = toggle
        ? new MutationObserver(
            safe(() => {
              manual = toggle.dataset.state === "paused";
              syncIdle();
            }),
          )
        : null;
      if (toggle) pauseButton?.observe(toggle, { attributes: true, attributeFilter: ["data-state", "disabled"] });

      return () => {
        stopWaiting();
        controller?.stop();
        controller = null;
        visibility.disconnect();
        pauseButton?.disconnect();
        cta?.removeEventListener("pointerenter", onEnter);
        cta?.removeEventListener("pointerleave", onLeave);
        cta?.removeEventListener("focus", onFocus);
        cta?.removeEventListener("blur", onBlur);
        window.removeEventListener(DEMO_BEAT_EVENT, onBeat);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    });

    return () => mm.revert();
  });

  return null;
}
