"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Mascot } from "@/features/illustration/Mascot";
import { markTourSeen } from "./tour-api";
import { TOUR_STEPS, initialTourState, resolveTarget, tourReducer } from "./tour-machine";
import { TourSpotlight } from "./TourSpotlight";
import { TourStepPreview } from "./TourStepPreview";

export type FirstEntryTourProps = {
  /** first-run records the tour as seen on close; replay never calls the API (D-19). */
  mode: "first-run" | "replay";
  /** Replay focus target (the Help menu trigger); first-run falls back to the page h1. */
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
};

type Measurable = { getBoundingClientRect: () => DOMRect };

function rectOf(x: number, y: number, width: number, height: number): DOMRect {
  return {
    x,
    y,
    width,
    height,
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  } as DOMRect;
}

/** Gap between the anchor and the bubble, and the bubble's margin to the viewport edges. */
const SIDE_OFFSET = 16;
const COLLISION_PADDING = 16;

type Box = { top: number; bottom: number; left: number; width: number };

/**
 * Where the bubble's anchor point goes so the whole bubble stays on screen. The bubble
 * always opens downward from this 0x0 point (side bottom), so its top is the point plus
 * SIDE_OFFSET; Radix then only has to keep it clear of the left and right edges.
 *
 * - a target: below it when the bubble fits there, else above it, else (a target taller
 *   than the room on either side) as close below its top edge as the screen allows,
 *   overlapping the target rather than leaving the screen;
 * - no target (a centered step): from the screen centre, pushed up only as far as needed.
 *
 * In every case the bubble's top is kept between the top margin and the lowest top that
 * still fits above the bottom margin.
 */
export function bubbleAnchor(
  viewport: { width: number; height: number },
  target: Box | null,
  bubbleHeight: number,
): { x: number; y: number } {
  const highestTop = COLLISION_PADDING;
  const lowestTop = Math.max(highestTop, viewport.height - COLLISION_PADDING - bubbleHeight);
  const clamp = (top: number) => Math.min(Math.max(top, highestTop), lowestTop);

  if (!target) {
    return { x: viewport.width / 2, y: clamp(viewport.height / 2) - SIDE_OFFSET };
  }

  const below = target.bottom + SIDE_OFFSET;
  const above = target.top - SIDE_OFFSET - bubbleHeight;
  let top: number;

  if (below <= lowestTop) top = below;
  else if (above >= highestTop) top = above;
  else top = clamp(target.top + SIDE_OFFSET);

  return { x: target.left + target.width / 2, y: clamp(top) - SIDE_OFFSET };
}

/**
 * The five-step first-entry tour on a Radix modal Popover (ONBD-03, D-16, D-18).
 * One Popover.Content stays mounted across steps so the Next button keeps focus.
 * It never edits the passage, switches tabs, starts a scan or selects words; its
 * only network call is the first-run "seen" write.
 */
export default function FirstEntryTour({ mode, returnFocusTo, onClose }: FirstEntryTourProps) {
  const t = useTranslations("tour");
  const locale = useLocale();
  const titleId = useId();
  const bodyId = useId();
  const [state, dispatch] = useReducer(tourReducer, initialTourState);
  const [closed, setClosed] = useState(false);
  const closedRef = useRef(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef(returnFocusTo);
  const cutoutRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const centeredRef = useRef(false);

  const step = TOUR_STEPS[state.index]!;
  const isLast = state.index === TOUR_STEPS.length - 1;

  returnFocusRef.current = returnFocusTo;

  // The step's real element when it is on screen; otherwise the step is centered (full dim,
  // no hole). The tour never switches tab or mode to reveal one.
  const resolved = useMemo(() => resolveTarget(step.id, document), [step.id]);
  const target = resolved.kind === "element" ? resolved.el : null;

  // Before paint, so the anchor read for this step already knows whether it is centered.
  useLayoutEffect(() => {
    centeredRef.current = target === null;
  }, [target]);
  // Steps 3 and 4 teach with a small static figure when their control is not on screen.
  const preview =
    resolved.kind === "centered" && (step.id === "words" || step.id === "save") ? step.id : null;

  const handleCutout = useCallback((element: HTMLElement | null) => {
    cutoutRef.current = element;
  }, []);

  // A stable measurable that reads the cut-out's live rect, so the bubble follows the
  // glide (updatePositionStrategy="always" re-reads it every frame). bubbleAnchor turns
  // that rect into a point the bubble can open from without leaving the screen.
  const anchorRef = useRef<Measurable>({
    getBoundingClientRect: () => {
      const cutout = centeredRef.current ? null : cutoutRef.current?.getBoundingClientRect();
      const { x, y } = bubbleAnchor(
        { width: window.innerWidth, height: window.innerHeight },
        cutout && cutout.height > 0 ? cutout : null,
        contentRef.current?.offsetHeight ?? 0,
      );

      return rectOf(x, y, 0, 0);
    },
  });

  /** Optimistic: the UI closes first, then the first-run write fires once and its result is ignored. */
  const close = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    setClosed(true);
    onClose();
    if (mode === "first-run") void markTourSeen();
  }, [mode, onClose]);

  const next = useCallback(() => {
    if (state.index >= TOUR_STEPS.length - 1) close();
    else dispatch("next");
  }, [state.index, close]);

  // The region mounts empty and is filled after mount so the first step is announced too (D-20).
  const [announcement, setAnnouncement] = useState("");
  const stepTitle = t(`steps.${step.id}.title`);
  useEffect(() => {
    setAnnouncement(
      t("announce", { current: state.index + 1, total: TOUR_STEPS.length, title: stepTitle }),
    );
  }, [state.index, stepTitle, t]);

  return (
    <Popover open={!closed} modal>
      {closed ? null : <TourSpotlight target={target} onCutout={handleCutout} />}
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        side="bottom"
        align="center"
        ref={contentRef}
        sideOffset={SIDE_OFFSET}
        collisionPadding={COLLISION_PADDING}
        updatePositionStrategy="always"
        aria-label={t("label")}
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        // Only a screen shorter than the bubble itself scrolls it.
        className="max-h-[calc(100dvh-2rem)] w-72 max-w-[calc(100vw-2rem)] gap-2 overflow-y-auto rounded-xl p-4 sm:w-80"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          nextRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocusRef.current ?? document.querySelector<HTMLElement>("main h1");
          target?.focus();
        }}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          close();
        }}
        onKeyDown={(event) => {
          // Arrow keys mirror Next and Back while focus is inside the popover.
          if (event.key === "ArrowRight") {
            event.preventDefault();
            next();
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            dispatch("back");
          }
        }}
      >
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </p>
        <div className="flex items-center gap-3">
          {/* Keyed to the step so the CSS wiggle plays once per step; motion-safe only. */}
          <Mascot
            key={state.index}
            mood={isLast ? "cheer" : "hello"}
            size={64}
            className="size-12 origin-bottom motion-safe:animate-mascot-wiggle"
          />
          <div className="flex items-center gap-2">
            {TOUR_STEPS.map((tourStep, index) => (
              <span
                key={tourStep.id}
                aria-hidden="true"
                data-tour-dot=""
                data-current={index === state.index ? "" : undefined}
                className={`h-2 shrink-0 ${index === state.index ? "w-6 rounded-sm bg-primary" : "w-2 rounded-full bg-border"}`}
              />
            ))}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("counter", { current: state.index + 1, total: TOUR_STEPS.length })}
        </p>
        <h2 id={titleId} className="font-heading text-base font-semibold leading-snug tracking-normal">
          {stepTitle}
        </h2>
        <p id={bodyId} className="text-sm">
          {t(`steps.${step.id}.body`)}
        </p>
        {preview ? <TourStepPreview step={preview} locale={locale} /> : null}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" className="h-11 md:h-8" onClick={close}>
            {t("skip")}
          </Button>
          <div className="flex gap-2">
            {state.index > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 md:h-8"
                onClick={() => dispatch("back")}
              >
                {t("back")}
              </Button>
            ) : null}
            <Button ref={nextRef} type="button" className="h-11 md:h-8" onClick={next}>
              {isLast ? t("done") : t("next")}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
