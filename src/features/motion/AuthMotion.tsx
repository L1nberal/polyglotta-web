"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { startMascot, type MascotContextSafe } from "@/features/illustration/mascot-motion";
import { MOTION_OK_QUERY } from "./motion-queries";
import { observeScenes, type ContextSafe } from "./observe-scenes";
import { AUTH_RECIPES } from "./scenes/auth";
import { ONBOARDING_RECIPES } from "./scenes/onboarding";

gsap.registerPlugin(useGSAP);

/** Every recipe of the first-entry path: sign-in, sign-up, verification and the onboarding wizard. */
const AUTH_MOTION_RECIPES = [...AUTH_RECIPES, ...ONBOARDING_RECIPES];

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

/**
 * Lazy motion root of sign-in, sign-up, verification and onboarding (D-25). Loaded only through
 * AuthMotionLoader (next/dynamic, ssr: false) after hydration, so GSAP never ships in first-load JS
 * and the prerendered pages reference no GSAP chunk. It renders nothing: the feature components only
 * carry data-motion attributes and the shared engine (observe-scenes.ts) plays the matching recipes.
 * Everything lives inside gsap.matchMedia(), so reduced motion creates no observer and no tween, and a
 * live OS change reverts or rebuilds it. No ScrollTrigger is registered on auth pages.
 */
export default function AuthMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK_QUERY, (_context, contextSafe) => {
      const stopScenes = observeScenes({
        root: document.body,
        tweener: gsap,
        contextSafe: contextSafe as unknown as ContextSafe | undefined,
        recipes: AUTH_MOTION_RECIPES,
      });

      // M9 (D-37): the 128px mascot gets pointer eyes (fine pointer) or a drift (touch), a blink and
      // breathing. Auth has no pause control, so every idle tween ends within 5000 ms of load (WCAG 2.2.2);
      // the pointer eyes answer the visitor and stay until navigation. The recipe only moves the
      // mascot's own parts, never a field, button or form.
      const svg = document.querySelector('[data-motion="auth-mascot"] svg');
      const mascot = svg
        ? startMascot(gsap, svg, {
            pointer: window.matchMedia(FINE_POINTER_QUERY).matches,
            idleLimitMs: 5000,
            contextSafe: contextSafe as unknown as MascotContextSafe | undefined,
          })
        : null;

      return () => {
        mascot?.stop();
        stopScenes();
      };
    });

    return () => mm.revert();
  });

  return null;
}
