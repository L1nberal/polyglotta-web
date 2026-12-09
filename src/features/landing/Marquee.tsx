import { Sparkle } from "@/features/illustration/Sparkle";
import { MARQUEE_WORDS } from "@/features/illustration/illustration-words";

/** Each group shows the words twice, so one group is wider than any screen (about 2400px). */
const GROUP_WORDS = [...MARQUEE_WORDS, ...MARQUEE_WORDS];

function MarqueeGroup({ clone = false }: { clone?: boolean }) {
  return (
    <div data-marquee-group="" {...(clone ? { "data-marquee-clone": "" } : {})} className="flex shrink-0 items-center">
      {GROUP_WORDS.map((word, index) => [
        <span
          key={`w${index}`}
          lang={word.lang}
          className="whitespace-nowrap px-4 font-heading text-base font-semibold leading-10"
        >
          {word.text}
        </span>,
        <Sparkle key={`s${index}`} size={16} tone="sun" />,
      ])}
    </div>
  );
}

/**
 * Marquee strip (D-37 M1, UI-SPEC G-06-3.4). Server component, full bleed, rendered by the landing
 * page between the public header and the hero. A fixed 40px indigo strip of sample words in vi, en
 * and zh with sun sparkle separators: decoration (D-04), so the whole strip is aria-hidden and has
 * no focusable child.
 *
 * The track holds two identical groups; MarqueeMotion moves the track by xPercent -50 in a loop,
 * which lands the clone exactly where the first group started, so the loop has no seam at any
 * width. Without JavaScript, under reduced motion or with the chunk blocked, the strip shows its
 * first words clipped at the viewport edge: nothing is hidden and the height never changes.
 *
 * The strip uses overflow-hidden rather than overflow-x-clip (D15-A11Y): axe reads a word scrolled
 * out of a clip box as white text on the page background and reports a contrast failure, while a
 * hidden-overflow box is treated as clipping it.
 */
export function Marquee() {
  return (
    <div aria-hidden="true" data-marquee="" className="relative h-10 overflow-hidden bg-primary text-primary-foreground">
      <div data-marquee-track="" className="flex w-max items-center">
        <MarqueeGroup />
        <MarqueeGroup clone />
      </div>
    </div>
  );
}
