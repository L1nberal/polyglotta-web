"use client";

import dynamic from "next/dynamic";

/*
 * Loader for the first-entry path's motion (D-25): sign-in, sign-up, verification and onboarding.
 * `ssr: false` is only allowed in Client Components, which is why the server layout renders this tiny
 * loader instead of AuthMotion. GSAP is never part of first-load JS; a blocked or failed chunk renders
 * nothing (D-25), so every auth page keeps working.
 */
const AuthMotion = dynamic(() => import("./AuthMotion").catch(() => ({ default: () => null })), {
  ssr: false,
});

export function AuthMotionLoader() {
  return <AuthMotion />;
}
