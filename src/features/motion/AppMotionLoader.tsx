"use client";

import dynamic from "next/dynamic";

/*
 * Loader for the learning app's motion (D-25). `ssr: false` is only allowed in Client Components,
 * which is why the server layout renders this tiny loader instead of AppMotion. GSAP is never part of
 * first-load JS; a blocked or failed chunk renders nothing (D-25), so every page keeps working.
 */
const AppMotion = dynamic(() => import("./AppMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});

export function AppMotionLoader() {
  return <AppMotion />;
}
