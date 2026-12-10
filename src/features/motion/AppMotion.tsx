"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { MOTION_OK_QUERY } from "./motion-queries";
import { isReactOwned, observeScenes, type ContextSafe } from "./observe-scenes";
import { ANALYZE_RECIPES } from "./scenes/analyze";
import { COLLECTIONS_RECIPES } from "./scenes/collections";
import { STUDY_RECIPES } from "./scenes/study";

gsap.registerPlugin(useGSAP);

/** Every recipe of the learning app: analyze, collections and study. */
const APP_RECIPES = [...ANALYZE_RECIPES, ...COLLECTIONS_RECIPES, ...STUDY_RECIPES];

/**
 * Lazy motion root of the learning app (D-25). Loaded only through AppMotionLoader
 * (next/dynamic, ssr: false) after hydration, so GSAP never ships in first-load JS. It renders
 * nothing: feature components only carry data-motion attributes and one MutationObserver
 * (observe-scenes.ts) plays the matching recipes. Everything lives inside gsap.matchMedia(), so
 * reduced motion creates no observer and no tween, and a live OS change reverts or rebuilds it.
 * No ScrollTrigger is registered on app pages.
 */
export default function AppMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK_QUERY, (_context, contextSafe) =>
      observeScenes({
        root: document.body,
        tweener: gsap,
        contextSafe: contextSafe as unknown as ContextSafe | undefined,
        recipes: APP_RECIPES,
        // Pages stream behind the (app) loading state: never move a node before React hydrates it.
        isReady: isReactOwned,
      }),
    );

    return () => mm.revert();
  });

  return null;
}
