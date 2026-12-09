"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useLayoutEffect, useRef, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { SPOTLIGHT_PADDING } from "./tour-machine";

gsap.registerPlugin(useGSAP);

const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";
const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const GLIDE = { duration: 0.35, ease: "power2.inOut" } as const;
/** Width of the light ring around the hole; 0 when there is no hole (a centered step). */
const RING_PX = 2;

type Box = { x: number; y: number; width: number; height: number; ring: number };
/** How the cut-out reaches a box: jump, glide from where it is, or follow a layout change. */
type Move = "set" | "glide" | "refresh";

/** The target's rect inflated by SPOTLIGHT_PADDING, or a 0x0 box at the viewport centre (a centered step). */
function measure(target: HTMLElement | null): Box {
  if (target?.isConnected) {
    const rect = target.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left - SPOTLIGHT_PADDING,
        y: rect.top - SPOTLIGHT_PADDING,
        width: rect.width + SPOTLIGHT_PADDING * 2,
        height: rect.height + SPOTLIGHT_PADDING * 2,
        ring: RING_PX,
      };
    }
  }

  return { x: window.innerWidth / 2, y: window.innerHeight / 2, width: 0, height: 0, ring: 0 };
}

function swallow(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export type TourSpotlightProps = {
  /** The step's element, or null for a centered step (the whole screen is dimmed, no hole). */
  target: HTMLElement | null;
  /** Receives the live cut-out element so the popover can anchor to its moving rect. */
  onCutout: (element: HTMLElement | null) => void;
};

/**
 * Dim layer and cut-out for the first-entry tour (D-16, D-20). One portal on
 * document.body holds a transparent blocker, so the page below cannot be clicked
 * (clicking it does nothing, it never dismisses), and one cut-out whose huge
 * box-shadow dims everything around the hole. GSAP glides the cut-out between
 * steps; under reduced motion it jumps. Width and height are tweened on this one
 * element: the single deliberate exception to the transform-only rule.
 *
 * Loaded only inside the lazily imported FirstEntryTour, so GSAP stays out of the
 * learning app's initial code (D-05).
 */
export function TourSpotlight({ target, onCutout }: TourSpotlightProps) {
  const cutoutRef = useRef<HTMLDivElement>(null);
  const moveRef = useRef<((box: Box, how: Move) => void) | null>(null);
  const placedRef = useRef(false);
  const lastBoxRef = useRef<Box | null>(null);

  // One matchMedia for the cut-out's whole life: a live OS toggle swaps the move
  // function and re-places the cut-out; nothing is reverted per step, so a glide
  // always starts from where the cut-out really is.
  useGSAP(
    (_context, contextSafe) => {
      const cutout = cutoutRef.current;
      if (!cutout) return;

      const mm = gsap.matchMedia();
      mm.add({ motion: MOTION_QUERY, reduce: REDUCE_QUERY }, (context, safeInMedia) => {
        const glides = context.conditions?.motion === true;
        const wrap = safeInMedia ?? contextSafe;

        const run = (box: Box, how: Move) => {
          const vars = {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            "--tour-ring": `${box.ring}px`,
          };

          if (!glides || how === "set") {
            gsap.killTweensOf(cutout);
            gsap.set(cutout, vars);
            return;
          }

          if (how === "refresh") {
            // Follow a resize or scroll without cutting a running glide short.
            const running = gsap.getTweensOf(cutout)[0];
            if (!running) {
              gsap.set(cutout, vars);
              return;
            }
            const remaining = Math.max(0.1, running.duration() - running.time());
            gsap.to(cutout, { ...vars, ...GLIDE, duration: remaining, overwrite: true });
            return;
          }

          gsap.killTweensOf(cutout);
          gsap.to(cutout, { ...vars, ...GLIDE });
        };
        const move = wrap ? (wrap(run) as typeof run) : run;

        moveRef.current = move;
        // A live reduced-motion change re-runs this handler after the revert: put the cut-out back.
        if (lastBoxRef.current) move(lastBoxRef.current, "set");

        return () => {
          if (moveRef.current === move) moveRef.current = null;
        };
      });

      return () => {
        placedRef.current = false;
        mm.revert();
      };
    },
    { scope: cutoutRef },
  );

  useLayoutEffect(() => {
    const cutout = cutoutRef.current;
    onCutout(cutout);
    return () => onCutout(null);
  }, [onCutout]);

  // Scroll the target into view first, then measure, so the hole is never off screen.
  useLayoutEffect(() => {
    target?.scrollIntoView?.({ block: "center", behavior: "auto" });

    const place = (how: Move) => {
      const box = measure(target);
      lastBoxRef.current = box;
      moveRef.current?.(box, how);
    };

    place(placedRef.current ? "glide" : "set");
    placedRef.current = true;

    let frame = 0;
    const refresh = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        place("refresh");
      });
    };

    window.addEventListener("resize", refresh);
    window.addEventListener("scroll", refresh, { capture: true, passive: true });
    const observer = target && typeof ResizeObserver !== "undefined" ? new ResizeObserver(refresh) : null;
    if (target) observer?.observe(target);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("scroll", refresh, { capture: true });
      observer?.disconnect();
    };
  }, [target]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      {/* Below the popover (z-50) and above the page: keeps the page from being clicked. It does nothing. */}
      <div
        aria-hidden="true"
        data-tour-blocker=""
        className="fixed inset-0 z-40"
        style={{ pointerEvents: "auto" }}
        onPointerDown={swallow}
        onMouseDown={swallow}
        onClick={swallow}
      />
      <div
        ref={cutoutRef}
        aria-hidden="true"
        data-tour-cutout=""
        className="pointer-events-none fixed left-0 top-0 z-40 size-0 rounded-xl"
        style={{
          // White ring, a sun ring at twice its width, then the cool 55% dim (D-20, D-21, D-34, D-35).
          boxShadow:
            "0 0 0 var(--tour-ring, 0px) var(--card), 0 0 0 calc(var(--tour-ring, 0px) * 2) var(--sun), 0 0 0 100vmax rgb(30 33 71 / 0.55)",
        }}
      />
    </>,
    document.body,
  );
}
