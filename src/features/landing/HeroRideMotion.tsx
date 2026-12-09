"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PIN_HERO_QUERY } from "./demo-motion";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** The mascot never rises above this gap under the pinned wrapper's top edge, in px. */
const EDGE_GAP = 8;
/** Most the mascot climbs in the rise beat, and the least worth climbing at all, in px. */
const MAX_RISE = 48;
const MIN_RISE = 12;
/** Most the cheer beat climbs on top of the rise, in px (and never more than a third of it). */
const MAX_CHEER = 16;
/** Bubble drift in px at multiplier 1, and the blobs' drift, in px. */
const BUBBLE_DRIFT = 14;
const BLOB_DRIFT = 40;

/** Timeline units: rise 0 to 1, look 1 to 2, cheer 2 to 3 (UI-SPEC G-06-3.4 M4). */
const BEAT = 1;

function part(mascot: Element, name: string): Element | null {
  return mascot.querySelector(`[data-mascot-part="${name}"]`);
}

/**
 * Pinned hero ride (D-37 M4, UI-SPEC G-06-3.4). Loaded only through next/dynamic with ssr:false
 * (D-15), renders nothing. On a laptop-sized window with motion allowed (PIN_HERO_QUERY) the hero
 * wrapper pins for 600px of scroll while one scrubbed timeline plays three beats: the mascot rises
 * from behind the demo card (the five bubbles and two blobs drift with it), its mouth opens and it
 * leans, then it cheers with full cheeks. The scroll is the visitor's own, so it is exempt from the
 * pause rule; the pin never snaps, captures the wheel or touches focus.
 *
 * Only decoration moves: the mascot wrapper and its static paws, the mascot's mouth and cheek
 * parts, and the bubble and blob wrappers. The headline, tagline, buttons, links, the demo card
 * and the mascot's eyes (MascotMotion's) are never targeted, and these wrappers are no longer
 * moved by the parallax scene, so no element answers to two scroll triggers.
 *
 * `rise` is the free space between the pinned wrapper's top edge and the mascot's top edge at rest,
 * less 8px, capped at 48px. It is a function read again on every refresh (invalidateOnRefresh), so
 * a resize or a late font never leaves the mascot above or clipped by the wrapper's edge. The cheer
 * climbs a further third of the rise (at most 16px) only where that room exists, so the 8px gap
 * holds through the whole ride. Under 12px of rise the mascot and its paws do not climb at all.
 * Elsewhere (phones, tablets, short or very tall windows, reduced motion, no JS, a blocked chunk)
 * there is no pin and the hero stays static with its mascot peeking. A reader already past the
 * hero's top edge when this module starts is never jumped into a pin (mirrors the How scene).
 */
export default function HeroRideMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();

    mm.add(PIN_HERO_QUERY, (_context, contextSafe) => {
      const pin = document.querySelector<HTMLElement>("[data-hero-pin]");
      if (!pin) return;
      // Never jump a reader who is already at or past the hero.
      if (pin.getBoundingClientRect().top <= 0) return;

      const mascot = pin.querySelector<HTMLElement>("[data-hero-mascot]");
      const paws = pin.querySelector<HTMLElement>("[data-hero-mascot-paws]");
      const wrappers = Array.from(pin.querySelectorAll<HTMLElement>("[data-parallax]"));
      const bubbles = wrappers.filter((wrapper) => wrapper.querySelector("[data-hero-bubble]"));
      const blobs = wrappers.filter((wrapper) => !wrapper.querySelector("[data-hero-bubble]"));

      /** Room left above the mascot at rest, less the edge gap (read while the timeline is at 0). */
      const room = () =>
        mascot ? Math.max(0, mascot.getBoundingClientRect().top - pin.getBoundingClientRect().top - EDGE_GAP) : 0;
      const rise = () => {
        const climb = Math.min(MAX_RISE, room());
        return climb < MIN_RISE ? 0 : climb;
      };
      const cheerClimb = () => Math.max(0, Math.min(MAX_CHEER, rise() / 3, room() - rise()));
      const climbs = rise() > 0;

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: pin,
          pin: true,
          start: "top top",
          end: "+=600",
          scrub: 0.6,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // rise (0 - 1): the decorations drift, the mascot climbs out from behind the card.
      if (bubbles.length > 0) {
        tl.to(bubbles, { y: (index: number) => -BUBBLE_DRIFT * (0.6 + index * 0.2), duration: BEAT }, 0);
      }
      if (blobs.length > 0) tl.to(blobs, { y: -BLOB_DRIFT, duration: BEAT }, 0);

      if (mascot) {
        const climb = { y: () => -rise() };
        tl.fromTo(
          mascot,
          climbs ? { rotation: 4, y: 0 } : { rotation: 4 },
          climbs ? { rotation: 0, ...climb, duration: BEAT } : { rotation: 0, duration: BEAT },
          0,
        );
        if (paws && climbs) {
          // The paws grip the card's edge at rest; they ride up with the body and fade out so they
          // never stay on the edge while the mascot climbs (G-06-3.8).
          tl.fromTo(paws, { y: 0 }, { ...climb, duration: BEAT }, 0);
          tl.fromTo(paws, { opacity: 1 }, { opacity: 0, duration: BEAT * 0.4 }, 0);
        }

        // look (1 - 2): the mouth opens and the mascot leans.
        const smile = part(mascot, "mouth-smile");
        const open = part(mascot, "mouth-open");
        if (smile) tl.fromTo(smile, { opacity: 1 }, { opacity: 0, duration: BEAT }, BEAT);
        if (open) tl.fromTo(open, { opacity: 0 }, { opacity: 1, duration: BEAT }, BEAT);
        // Later beats never render their start values at once: the first beat's tilt is the rest state.
        tl.fromTo(mascot, { rotation: 0 }, { rotation: -5, duration: BEAT, immediateRender: false }, BEAT);

        // cheer (2 - 3): a last short climb where there is room, cheeks swell, the lean unwinds.
        const cheeks = ["cheek-l", "cheek-r"].map((name) => part(mascot, name)).filter((el): el is Element => !!el);
        if (cheeks.length > 0) tl.fromTo(cheeks, { scale: 1 }, { scale: 1.25, duration: BEAT }, BEAT * 2);
        tl.fromTo(
          mascot,
          climbs ? { rotation: -5, y: () => -rise() } : { rotation: -5 },
          climbs
            ? { rotation: 0, y: () => -(rise() + cheerClimb()), duration: BEAT, immediateRender: false }
            : { rotation: 0, duration: BEAT, immediateRender: false },
          BEAT * 2,
        );
      }

      // The pin adds a spacer: let every trigger below it measure it, then once more when the web
      // font changes the text metrics.
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      if (contextSafe && typeof document.fonts?.ready?.then === "function") {
        void document.fonts.ready.then(contextSafe(() => ScrollTrigger.refresh()) as () => void);
      }
    });

    return () => mm.revert();
  });

  return null;
}
