/**
 * Mascot life recipe (D-37 M3, M9, M10; UI-SPEC G-06-3.4). Pure: no GSAP import, not even a type
 * import, and no landing or motion import, so the illustration folder stays server-safe. The lazy
 * caller hands in `gsap` as a MascotTweener (the hero's MascotMotion now, the auth and app motion
 * layers later) together with the Mascot's root svg.
 *
 * What it drives, by transform and opacity of the [data-mascot-part] elements only:
 * - pointer eyes (fine pointer only): one passive pointermove listener on window moves both pupils
 *   through quickTo, the offset clamped to 3 user units, so the r 3.4 pupil stays in the r 7.5 eye;
 * - touch drift (coarse pointer): the pupils glance to a random point within 2 units every 2.5 to 5s;
 * - blink every 3 to 6s: eyes and pupils scaleY 1 to 0.1 to 1 in 0.16s;
 * - breathing: body scaleY 1.012, scaleX 0.996, 2.2s sine.inOut yoyo;
 * - expressions wow, happy and idle; wow and happy fall back to idle after 1.2s.
 *
 * Without idleLimitMs (the hero) breathing repeats endlessly and the caller pauses the idle loops
 * through setIdlePaused (Pause button, off screen, hidden tab). With idleLimitMs (auth, WCAG 2.2.2
 * without a control) nothing is endless: breathing and drift use finite repeats that end within the
 * limit and the blink stops scheduling at the limit; the pointer eyes stay because they answer the
 * visitor. stop() kills everything it created and removes its listener; it does not reset styles,
 * which the caller's gsap context revert (or the next mount) owns.
 */

export type MascotVars = Record<string, unknown>;

/** What the recipe needs from a tween or a delayed call. */
export interface MascotTween {
  pause(): unknown;
  resume(): unknown;
  kill(): unknown;
}

/** A quickTo setter: retargets one property of one element; GSAP exposes its one reused tween. */
export type MascotQuickTo = ((value: number) => unknown) & { tween?: MascotTween };

/** The slice of `gsap` the recipe calls. */
export interface MascotTweener {
  to(targets: unknown, vars: MascotVars): MascotTween;
  set(targets: unknown, vars: MascotVars): unknown;
  quickTo(target: unknown, property: string, vars?: MascotVars): MascotQuickTo;
  delayedCall(delay: number, callback: () => void): MascotTween;
}

/** `contextSafe` from gsap.matchMedia or useGSAP: callbacks it wraps add their tweens to the context. */
export type MascotContextSafe = <F extends (...args: never[]) => unknown>(fn: F) => F;

export type MascotExpression = "wow" | "happy" | "idle";

export interface MascotController {
  express(name: MascotExpression): void;
  /** Pauses or resumes the idle loops (breathing, blink, drift). The pointer eyes are exempt. */
  setIdlePaused(paused: boolean): void;
  /** Kills every tween and pending call and removes the pointer listener. */
  stop(): void;
}

export interface MascotOptions {
  /** True for a fine, hovering pointer: the pupils follow it; otherwise they drift on their own. */
  pointer: boolean;
  /** Bounded run (auth): every idle tween and call ends within this many ms of the start. */
  idleLimitMs?: number;
  /** Wraps the recipe's later callbacks so their tweens join the caller's gsap context. */
  contextSafe?: MascotContextSafe;
}

export const MASCOT_PART_NAMES = [
  "body",
  "eye-l",
  "eye-r",
  "pupil-l",
  "pupil-r",
  "brow-l",
  "brow-r",
  "mouth-smile",
  "mouth-open",
  "mouth-grin",
  "cheek-l",
  "cheek-r",
] as const;

export type MascotPartName = (typeof MASCOT_PART_NAMES)[number];
export type MascotParts = Record<MascotPartName, Element>;

/** Pointer eyes: the reach of a pupil, the pointer distance (user units) per unit of offset, quickTo feel. */
const POINTER_REACH = 3;
const POINTER_FALLOFF = 8;
const EYE_FOLLOW = { duration: 0.25, ease: "power3" };
/** Touch drift: reach, wait range (s) and glance duration. */
const DRIFT_REACH = 2;
const DRIFT_WAIT: readonly [number, number] = [2.5, 5];
const DRIFT_DURATION = 0.6;
/** Blink: wait range (s), one leg of the yoyo (0.16s in total) and how far the eye closes. */
const BLINK_WAIT: readonly [number, number] = [3, 6];
const BLINK_LEG = 0.08;
const BLINK_SCALE_Y = 0.1;
/** Breathing, one leg of the yoyo. */
const BREATH = { scaleY: 1.012, scaleX: 0.996, duration: 2.2, ease: "sine.inOut" };
/** Expressions. */
const EXPRESSION_RESET = 1.2;
const IDLE_DURATION = 0.3;
const WOW_BROW_LIFT = 3;
const WOW_EYE_SCALE = 1.12;

/**
 * The happy expression (M3, M10) as out-and-back vars per part. Each `to` plays two keyframes that
 * end at rest (0.6s in total, no repeat) and clears its property on the way back, so the server
 * mood's own look returns. `from` is the rest value, for a fromTo caller (the app scenes' decorate).
 * GSAP writes defaults into vars objects it is given: pass copies (cloneMascotVars), never these.
 */
export type MascotHappyPart = "mouth-grin" | "cheek-l" | "cheek-r" | "body";

export const MASCOT_HAPPY: Readonly<Record<MascotHappyPart, { from: MascotVars; to: MascotVars }>> = {
  "mouth-grin": {
    from: { opacity: 0 },
    to: {
      keyframes: [
        { opacity: 1, duration: 0.2, ease: "power2.out" },
        { opacity: 0, duration: 0.4, ease: "power1.in", clearProps: "opacity" },
      ],
    },
  },
  "cheek-l": {
    from: { scale: 1 },
    to: {
      keyframes: [
        { scale: 1.25, duration: 0.3, ease: "power2.out" },
        { scale: 1, duration: 0.3, ease: "power2.inOut", clearProps: "transform" },
      ],
    },
  },
  "cheek-r": {
    from: { scale: 1 },
    to: {
      keyframes: [
        { scale: 1.25, duration: 0.3, ease: "power2.out" },
        { scale: 1, duration: 0.3, ease: "power2.inOut", clearProps: "transform" },
      ],
    },
  },
  body: {
    from: { y: 0 },
    to: {
      keyframes: [
        { y: -8, duration: 0.25, ease: "power2.out" },
        { y: 0, duration: 0.35, ease: "back.out(3)", clearProps: "y" },
      ],
    },
  },
};

/** A deep enough copy of tween vars (top level and keyframes) for GSAP to write into. */
export function cloneMascotVars(vars: MascotVars): MascotVars {
  const copy: MascotVars = { ...vars };
  if (Array.isArray(vars.keyframes)) copy.keyframes = (vars.keyframes as MascotVars[]).map((frame) => ({ ...frame }));
  return copy;
}

/** Rest values per server mood (Mascot.tsx): brow lift and the visible mouth. */
const REST: Record<string, { browL: number; browR: number; smile: number; grin: number }> = {
  hello: { browL: 0, browR: 0, smile: 1, grin: 0 },
  cheer: { browL: -2, browR: -2, smile: 0, grin: 1 },
  think: { browL: -2, browR: 0, smile: 1, grin: 0 },
};

/**
 * A grin that is already showing (the cheer mood) cannot fade in and out like the hidden one of
 * hello and think: that would blank the mouth for 0.6s. It pops instead, out and back like the rest.
 */
const GRIN_POP: { from: MascotVars; to: MascotVars } = {
  from: { scale: 1 },
  to: {
    keyframes: [
      { scale: 1.18, duration: 0.3, ease: "power2.out" },
      { scale: 1, duration: 0.3, ease: "power2.inOut", clearProps: "transform" },
    ],
  },
};

/** The happy expression as one step per part, for callers that play it through their own engine. */
export interface MascotHappyStep {
  target: Element;
  from: MascotVars;
  to: MascotVars;
}

/**
 * The happy expression (M10) for a caller that tweens part by part (the app scenes' `decorate`):
 * fresh copies of the vars, an explicit duration equal to the keyframes' total so no engine default
 * squeezes them, and the mood-aware grin. Parts the svg lacks are skipped; a bare svg gives [].
 */
export function happySteps(svg: Element): MascotHappyStep[] {
  const grinShows = (REST[svg.getAttribute("data-mascot-mood") ?? "hello"] ?? REST.hello!).grin === 1;
  const steps: MascotHappyStep[] = [];
  for (const name of Object.keys(MASCOT_HAPPY) as MascotHappyPart[]) {
    const target = svg.querySelector(`[data-mascot-part="${name}"]`);
    if (!target) continue;
    const entry = name === "mouth-grin" && grinShows ? GRIN_POP : MASCOT_HAPPY[name];
    const to = cloneMascotVars(entry.to);
    const length = Array.isArray(to.keyframes)
      ? (to.keyframes as MascotVars[]).reduce((sum, frame) => sum + Number(frame.duration ?? 0), 0)
      : 0;
    steps.push({ target, from: { ...entry.from }, to: { ...to, duration: length } });
  }
  return steps;
}

/** The twelve hooked parts by name, or null when any is missing. */
export function findMascotParts(svg: Element): MascotParts | null {
  const parts: Partial<MascotParts> = {};
  for (const name of MASCOT_PART_NAMES) {
    const element = svg.querySelector(`[data-mascot-part="${name}"]`);
    if (!element) return null;
    parts[name] = element;
  }
  return parts as MascotParts;
}

const between = ([min, max]: readonly [number, number]) => min + Math.random() * (max - min);

export function startMascot(gsap: MascotTweener, svg: Element, options: MascotOptions): MascotController {
  const parts = findMascotParts(svg);
  const inert: MascotController = { express() {}, setIdlePaused() {}, stop() {} };
  if (!parts) return inert;

  const safe = <F extends (...args: never[]) => unknown>(fn: F): F =>
    options.contextSafe ? options.contextSafe(fn) : fn;
  const limit = options.idleLimitMs === undefined ? undefined : options.idleLimitMs / 1000;
  const rest = REST[svg.getAttribute("data-mascot-mood") ?? "hello"] ?? REST.hello!;
  const eyes = [parts["eye-l"], parts["eye-r"]];
  const pupils = [parts["pupil-l"], parts["pupil-r"]];

  let stopped = false;
  let idlePaused = false;
  /** Running idle tweens and pending idle calls: paused, resumed and killed together. */
  const idle = new Set<MascotTween>();
  /** Running expression tweens and the pending reset to idle. */
  let expression: MascotTween[] = [];
  let resetCall: MascotTween | null = null;
  const cleanups: (() => void)[] = [];

  const track = (tween: MascotTween) => {
    idle.add(tween);
    if (idlePaused) tween.pause();
    return tween;
  };

  /**
   * A repeating idle step. With a limit, the step is scheduled only if its wait plus its own
   * duration still ends inside the limit, measured on the recipe's scheduled clock.
   */
  const loop = (wait: readonly [number, number], length: number, step: () => MascotTween) => {
    let clock = 0;
    // The previous step's tween finished long before the next one: drop it so the set stays small.
    let current: MascotTween | null = null;
    const schedule = () => {
      if (stopped) return;
      const delay = between(wait);
      if (limit !== undefined && clock + delay + length > limit) return;
      clock += delay;
      const call = track(
        gsap.delayedCall(
          delay,
          safe(() => {
            idle.delete(call);
            if (stopped) return;
            if (current) idle.delete(current);
            current = track(step());
            schedule();
          }),
        ),
      );
    };
    schedule();
  };

  // Pointer eyes or touch drift.
  if (options.pointer) {
    const follow = pupils.map((pupil) => ({
      x: gsap.quickTo(pupil, "x", EYE_FOLLOW),
      y: gsap.quickTo(pupil, "y", EYE_FOLLOW),
    }));
    cleanups.push(() => {
      for (const { x, y } of follow) {
        x.tween?.kill();
        y.tween?.kill();
      }
    });
    const view = svg.ownerDocument.defaultView;
    if (view) {
      const onPointer = safe((event: { clientX: number; clientY: number }) => {
        const box = svg.getBoundingClientRect();
        const unit = box.width > 0 ? box.width / 64 : 1;
        eyes.forEach((eye, index) => {
          const rect = eye.getBoundingClientRect();
          const dx = (event.clientX - (rect.left + rect.width / 2)) / unit;
          const dy = (event.clientY - (rect.top + rect.height / 2)) / unit;
          const distance = Math.hypot(dx, dy);
          const scale = distance > 0 ? Math.min(POINTER_REACH, distance / POINTER_FALLOFF) / distance : 0;
          follow[index]!.x(dx * scale);
          follow[index]!.y(dy * scale);
        });
      });
      const listener = onPointer as unknown as EventListener;
      view.addEventListener("pointermove", listener, { passive: true });
      cleanups.push(() => view.removeEventListener("pointermove", listener));
    }
  } else {
    loop(DRIFT_WAIT, DRIFT_DURATION, () => {
      const angle = Math.random() * Math.PI * 2;
      const reach = Math.random() * DRIFT_REACH;
      return gsap.to(pupils, {
        x: Math.cos(angle) * reach,
        y: Math.sin(angle) * reach,
        duration: DRIFT_DURATION,
        ease: "sine.inOut",
      });
    });
  }

  // Blink: eyes and pupils close and open (one yoyo leg each way).
  loop(BLINK_WAIT, BLINK_LEG * 2, () =>
    gsap.to([...eyes, ...pupils], {
      scaleY: BLINK_SCALE_Y,
      duration: BLINK_LEG,
      ease: "power2.inOut",
      yoyo: true,
      repeat: 1,
    }),
  );

  // Breathing: endless for the hero; with a limit, an even number of legs (odd repeat) ends at rest.
  const legs = limit === undefined ? Infinity : Math.floor(limit / BREATH.duration);
  const evenLegs = legs === Infinity ? Infinity : legs - (legs % 2);
  if (evenLegs >= 2) {
    track(
      gsap.to(parts.body, {
        ...BREATH,
        yoyo: true,
        repeat: evenLegs === Infinity ? -1 : evenLegs - 1,
      }),
    );
  }

  const clearExpression = () => {
    for (const tween of expression) tween.kill();
    expression = [];
    resetCall?.kill();
    resetCall = null;
  };

  const play = (targets: unknown, vars: MascotVars) => {
    expression.push(gsap.to(targets, vars));
  };

  const express = safe((name: MascotExpression) => {
    if (stopped) return;
    clearExpression();
    if (name === "wow") {
      play(parts["brow-l"], { y: rest.browL - WOW_BROW_LIFT, duration: 0.25, ease: "back.out(2.2)" });
      play(parts["brow-r"], { y: rest.browR - WOW_BROW_LIFT, duration: 0.25, ease: "back.out(2.2)" });
      play(eyes, { scale: WOW_EYE_SCALE, duration: 0.35, ease: "back.out(2.2)" });
      play(parts["mouth-smile"], { opacity: 0, duration: 0.12, ease: "power1.out" });
      play(parts["mouth-grin"], { opacity: 0, duration: 0.12, ease: "power1.out" });
      gsap.set(parts["mouth-open"], { scale: 0.6 });
      play(parts["mouth-open"], { opacity: 1, duration: 0.12, ease: "power1.out" });
      play(parts["mouth-open"], { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.35)" });
    } else if (name === "happy") {
      for (const [part, vars] of Object.entries(MASCOT_HAPPY)) {
        play(parts[part as MascotPartName], cloneMascotVars(vars.to));
      }
    } else {
      const back = { duration: IDLE_DURATION, ease: "power2.out" };
      play(parts["brow-l"], { y: rest.browL, ...back });
      play(parts["brow-r"], { y: rest.browR, ...back });
      play(eyes, { scale: 1, ...back });
      play(parts["mouth-smile"], { opacity: rest.smile, ...back });
      play(parts["mouth-open"], { opacity: 0, scale: 1, ...back });
      play(parts["mouth-grin"], { opacity: rest.grin, ...back });
      play([parts["cheek-l"], parts["cheek-r"]], { scale: 1, ...back });
      play(parts.body, { y: 0, ...back });
      return;
    }
    resetCall = gsap.delayedCall(
      EXPRESSION_RESET,
      safe(() => {
        resetCall = null;
        express("idle");
      }),
    );
  });

  return {
    express,
    setIdlePaused(paused) {
      if (stopped || paused === idlePaused) return;
      idlePaused = paused;
      for (const tween of idle) {
        if (paused) tween.pause();
        else tween.resume();
      }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      for (const cleanup of cleanups) cleanup();
      for (const tween of idle) tween.kill();
      idle.clear();
      clearExpression();
    },
  };
}
