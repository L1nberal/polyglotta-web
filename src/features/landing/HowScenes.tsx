import { Check, Link2 } from "lucide-react";
import { CardFan } from "@/features/illustration/CardFan";
import type { BlobTint } from "@/features/illustration/Blob";
import { WordBubble } from "@/features/illustration/WordBubble";
import type { HowSceneNodes } from "./HowItWorks";

/*
 * Decorative scenes for How it works (D-21, D-22). Server nodes, no GSAP, no text, nothing
 * focusable: the tiles and the stage are aria-hidden by their wrappers in HowItWorks and here.
 * No start state is hidden in CSS (no opacity-0): HowSceneMotion sets scene 2 and 3 start
 * states with gsap.set inside its own pinned branch, so every other visitor sees the static
 * tiles and the stage stays display:none. Parts the pinned timeline moves carry
 * `data-how-part`.
 */

/** Sits 4px outside a rounded-xl (12px) bubble, so its radius is 12 + 4 = 16px (rounded-2xl). */
const PICK_RING = "rounded-2xl border-[3px] border-primary";

/** Check badge shown on a picked bubble. */
function CheckBadge({ part }: { part?: boolean }) {
  return (
    <span
      {...(part ? { "data-how-part": "check" } : {})}
      className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground"
    >
      <Check aria-hidden="true" className="size-4" strokeWidth={3} />
    </span>
  );
}

/** Review dots: a border-coloured base with an indigo (bg-primary) layer the pinned scene fades in. */
function ReviewDots({ lit, part }: { lit: number; part?: boolean }) {
  return (
    <span className="flex gap-3">
      {[0, 1, 2, 3].map((index) => (
        <span key={index} className="relative size-3 rounded-full bg-border">
          <span
            {...(part ? { "data-how-part": "dot-lit" } : {})}
            className={`absolute inset-0 rounded-full bg-primary ${part || index < lit ? "" : "hidden"}`}
          />
        </span>
      ))}
    </span>
  );
}

/** Tile 1: a passage sheet, a link chip and four text bars on the teal tint. */
function PasteTile() {
  return (
    <div className="flex size-full items-center justify-center">
      <div className="relative flex h-36 w-28 flex-col gap-2.5 rounded-xl bg-card p-4 shadow-(--shadow-soft)">
        <span className="h-2 w-full rounded-sm bg-border" />
        <span className="h-2 w-4/5 rounded-sm bg-border" />
        <span className="h-2 w-full rounded-sm bg-border" />
        <span className="h-2 w-3/5 rounded-sm bg-border" />
        <span className="absolute -right-8 -top-3 flex h-7 items-center gap-1 rounded-md bg-sun px-2.5">
          <Link2 aria-hidden="true" className="size-3.5 text-sun-ink" />
          <span className="h-1.5 w-6 rounded-sm bg-sun-ink/30" />
        </span>
      </div>
    </div>
  );
}

/** Where each of the five tile bubbles sits, and whether it carries the pick ring and check. */
const TILE_BUBBLES: ReadonlyArray<{ tint: BlobTint; place: string; picked: boolean }> = [
  { tint: "teal", place: "left-[4%] top-2", picked: false },
  { tint: "coral", place: "left-[40%] top-11", picked: true },
  { tint: "sun", place: "left-[4%] top-20", picked: false },
  { tint: "coral", place: "left-[40%] top-[116px]", picked: true },
  { tint: "teal", place: "left-[4%] top-[152px]", picked: false },
];

/** Tile 2: five word bubbles without words, two of them picked, on the violet tint. */
function PickTile() {
  return (
    <>
      {TILE_BUBBLES.map((bubble, index) => (
        <span key={index} className={`absolute origin-top-left scale-[0.8] ${bubble.place}`}>
          <WordBubble tint={bubble.tint} />
          {bubble.picked ? (
            <>
              <span className={`absolute -inset-1 ${PICK_RING}`} />
              <CheckBadge />
            </>
          ) : null}
        </span>
      ))}
    </>
  );
}

/** Tile 3: a card fan and four review dots on the sun tint. */
function StudyTile() {
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3">
      <CardFan />
      <ReviewDots lit={3} />
    </div>
  );
}

/** Bubble positions in the 580 x 400 stage (pick scene). */
const STAGE_BUBBLES: ReadonlyArray<{ tint: BlobTint; place: string; picked: boolean }> = [
  { tint: "teal", place: "left-[10%] top-[16%]", picked: false },
  { tint: "coral", place: "right-[14%] top-[26%]", picked: true },
  { tint: "sun", place: "left-[28%] top-[46%]", picked: false },
  { tint: "coral", place: "right-[22%] top-[62%]", picked: true },
  { tint: "teal", place: "left-[12%] top-[74%]", picked: false },
];

const SCENE = "absolute inset-0 flex items-center justify-center rounded-2xl will-change-transform";

/** The pinned stage: paste, pick and study scenes stacked on top of one another (hidden unless pinned). */
function Stage() {
  return (
    <div
      aria-hidden="true"
      data-how-stage=""
      className="pointer-events-none relative hidden h-[400px] min-w-0 overflow-hidden rounded-2xl group-data-[how-mode=pinned]/how:block"
    >
      <div data-how-scene="paste" className={`${SCENE} bg-teal-tint`}>
        <div
          data-how-part="sheet"
          className="relative flex h-64 w-56 flex-col gap-3.5 rounded-2xl bg-card p-6 shadow-(--shadow-soft)"
        >
          <span data-how-part="bar" className="h-3 w-full origin-left rounded-sm bg-border" />
          <span data-how-part="bar" className="h-3 w-4/5 origin-left rounded-sm bg-border" />
          <span data-how-part="bar" className="h-3 w-full origin-left rounded-sm bg-border" />
          <span data-how-part="bar" className="h-3 w-3/5 origin-left rounded-sm bg-border" />
          <span
            data-how-part="chip"
            className="absolute -right-12 -top-5 flex h-9 origin-bottom-left items-center gap-1.5 rounded-md bg-sun px-3"
          >
            <Link2 aria-hidden="true" className="size-4 text-sun-ink" />
            <span className="h-2 w-10 rounded-sm bg-sun-ink/30" />
          </span>
        </div>
      </div>
      <div data-how-scene="pick" className={`${SCENE} bg-violet-tint`}>
        {STAGE_BUBBLES.map((bubble, index) => (
          <span key={index} data-how-part="bubble" className={`absolute ${bubble.place}`}>
            <WordBubble tint={bubble.tint} height={48} />
            {bubble.picked ? (
              <>
                <span data-how-part="ring" className={`absolute -inset-1 ${PICK_RING}`} />
                <CheckBadge part />
              </>
            ) : null}
          </span>
        ))}
      </div>
      <div data-how-scene="study" className={`${SCENE} flex-col gap-8 bg-sun-tint`}>
        <div data-how-part="fan" className="relative h-[213px] w-80">
          <CardFan className="h-auto w-80 overflow-visible" />
          <div
            data-how-part="flip"
            className="absolute left-[87px] top-[27px] h-40 w-[147px] will-change-transform"
          >
            <div className="absolute inset-0 flex items-center justify-center rounded-[23px] bg-teal-tint ring-2 ring-border">
              <span className="flex size-12 items-center justify-center rounded-full bg-teal text-teal-ink">
                <Check aria-hidden="true" className="size-7" strokeWidth={3} />
              </span>
            </div>
            <div
              data-how-part="flip-front"
              className="absolute inset-0 flex flex-col gap-3.5 rounded-[23px] bg-card p-5 ring-2 ring-border"
            >
              <span className="h-4 w-full rounded-sm bg-coral" />
              <span className="h-3 w-3/4 rounded-sm bg-teal" />
              <span className="h-3 w-full rounded-sm bg-border" />
              <span className="h-3 w-1/2 rounded-sm bg-border" />
            </div>
          </div>
        </div>
        <ReviewDots lit={0} part />
      </div>
    </div>
  );
}

/** Server nodes for HowItWorks' `scenes` prop: the three tiles and the hidden pinned stage. */
export const HowScenes: HowSceneNodes = {
  tiles: [<PasteTile key="paste" />, <PickTile key="pick" />, <StudyTile key="study" />],
  stage: <Stage />,
};
