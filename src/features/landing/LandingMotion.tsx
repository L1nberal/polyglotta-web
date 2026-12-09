"use client";

import dynamic from "next/dynamic";

/*
 * GSAP loader (D-05, D-15). `ssr: false` is only allowed in Client Components,
 * which is why the server landing page renders this tiny loader instead of the
 * motion modules. Each motion module is its own lazily loaded chunk, so GSAP is
 * never part of the initial JS or of the learning app. Nothing here imports
 * gsap itself. A blocked or failed chunk falls back to rendering nothing (D-25),
 * so the server-rendered page stays fully usable without motion.
 */
const HeroWordsMotion = dynamic(() => import("./HeroWordsMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const HeroDemoMotion = dynamic(() => import("./HeroDemoMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const HowSceneMotion = dynamic(() => import("./HowSceneMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const HeroRideMotion = dynamic(() => import("./HeroRideMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const ParallaxMotion = dynamic(() => import("./ParallaxMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const SectionReveals = dynamic(() => import("./SectionReveals").catch(() => ({ default: () => null })), {
  ssr: false,
});
const MascotMotion = dynamic(() => import("./MascotMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});
const MarqueeMotion = dynamic(() => import("./MarqueeMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});

export function LandingMotion() {
  return (
    <>
      <HeroWordsMotion />
      <HeroDemoMotion />
      <MascotMotion />
      <MarqueeMotion />
      <HowSceneMotion />
      <HeroRideMotion />
      <ParallaxMotion />
      <SectionReveals />
    </>
  );
}
