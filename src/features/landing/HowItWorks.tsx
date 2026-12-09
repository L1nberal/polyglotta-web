import type { ReactNode } from "react";
import { Blob } from "@/features/illustration/Blob";
import { WaveDivider } from "@/features/illustration/WaveDivider";

type Step = { title: string; body: string };

/** Decorative scene nodes for How it works (D-21, D-22): three 192px tiles and the pinned stage. */
export type HowSceneNodes = {
  tiles: readonly [ReactNode, ReactNode, ReactNode];
  stage: ReactNode;
};

/** Tint behind each tile: paste = teal, pick = violet, study = sun. */
const TILE_TINT = ["bg-teal-tint", "bg-violet-tint", "bg-sun-tint"] as const;

/**
 * "How it works": three ordered steps on a sky band under a wave (PUB-01, D-02, D-21).
 * Server component, no motion here. The static layout is three white cards with a scene
 * tile on top. From 1024 x 640 with motion allowed, HowSceneMotion sets
 * `data-how-mode="pinned"` on the section and the `group-data` variants below turn the
 * same markup into a pinned scene: the list stacks in a 5fr column with a highlight and a
 * progress bar, the inline tiles hide and the stage shows in the 6fr column. Nothing is
 * hidden in CSS while waiting for GSAP, so no-JS, reduced-motion and blocked-chunk visitors
 * keep the full static cards. The element ScrollTrigger pins is a full-width wrapper with no
 * margin, width cap or side padding; the centred container is its child (G-06-2 Fix R3), so
 * the pin never freezes a centring margin computed for an earlier window width. The wrapper has
 * its natural height in both modes (G-06-3 M7): the scene is centred in the viewport by the
 * pin's "center center" start, not by padding or a screen-tall box, so no empty band appears.
 */
export function HowItWorks({
  title,
  steps,
  scenes,
}: {
  title: string;
  steps: Step[];
  scenes?: HowSceneNodes;
}) {
  return (
    <section data-how-section="" className="group/how relative">
      <WaveDivider band="band-sky" />
      <div className="relative isolate overflow-x-clip bg-band-sky">
        <div
          aria-hidden="true"
          data-parallax="0.3"
          className="pointer-events-none absolute -left-20 bottom-10 -z-10"
        >
          <Blob tint="teal" size={256} />
        </div>
        <div
          data-how-pin=""
          className="w-full"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="font-heading text-2xl font-semibold tracking-normal">{title}</h2>
            <div className="mt-8 group-data-[how-mode=pinned]/how:mt-6 group-data-[how-mode=pinned]/how:grid group-data-[how-mode=pinned]/how:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] group-data-[how-mode=pinned]/how:items-center group-data-[how-mode=pinned]/how:gap-10">
              <div className="relative min-w-0 group-data-[how-mode=pinned]/how:pl-6">
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 hidden w-1 rounded-sm bg-border group-data-[how-mode=pinned]/how:block"
                >
                  <span
                    data-how-progress=""
                    className="block size-full origin-top rounded-sm bg-primary"
                  />
                </span>
                <ol className="grid gap-6 md:grid-cols-3 group-data-[how-mode=pinned]/how:grid-cols-1 group-data-[how-mode=pinned]/how:gap-3">
                  {steps.map((step, index) => (
                    <li
                      key={step.title}
                      data-reveal=""
                      className="relative isolate flex flex-col rounded-2xl bg-card p-6 transition-[translate,rotate,scale] duration-200 ease-(--ease-pop) motion-safe:hover:-translate-y-1 group-data-[how-mode=pinned]/how:p-4"
                    >
                      <span
                        aria-hidden="true"
                        data-how-active=""
                        className="absolute inset-0 -z-10 hidden rounded-2xl bg-accent group-data-[how-mode=pinned]/how:block"
                      />
                      {scenes ? (
                        <div
                          aria-hidden="true"
                          data-how-tile=""
                          className={`pointer-events-none relative mb-5 h-48 overflow-hidden rounded-xl group-data-[how-mode=pinned]/how:hidden ${TILE_TINT[index] ?? TILE_TINT[0]}`}
                        >
                          {scenes.tiles[index]}
                        </div>
                      ) : null}
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background"
                        >
                          {index + 1}
                        </span>
                        <h3 className="font-heading text-base font-semibold leading-snug">{step.title}</h3>
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">{step.body}</p>
                    </li>
                  ))}
                </ol>
              </div>
              {scenes?.stage}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
