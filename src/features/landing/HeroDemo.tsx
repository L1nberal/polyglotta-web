import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Locale } from "@/i18n/routing";
import { DemoCard } from "./DemoCard";
import { DemoPassage } from "./DemoPassage";
import { DEMO_CONTENT } from "./demo-content";

export type HeroDemoLabels = {
  alt: string;
  passageLabel: string;
  saved: string;
  pause: string;
  play: string;
};

/**
 * Hero demo in its final frame (D-01, D-09, D-15). Server-rendered: this is
 * also what crawlers, no-JS and reduced-motion visitors see. The frame reserves
 * exactly its natural height for the shortest passage: 300px below lg (16px padding,
 * 24px title row, two 16px gaps, the 36px passage floor, the 176px flashcard) and
 * 416px from lg (24px padding, title, two 24px gaps, the 88px passage floor, the
 * 208px flashcard). A longer passage grows the frame instead of leaving a dead gap
 * under the flashcard (G-06-3.5 #2, follow-up #1). Everything inside stays in the layout
 * while it animates (opacity, visibility and transforms only), so the
 * animation added by the motion module never shifts the page. It sits above the
 * blobs and the mascot (z-10); the word bubbles and the mascot's paws hang in front of
 * its edges (z-20). The mock is one labelled image; nothing inside it is
 * focusable. The mock is hidden until the motion module is ready, and the CSS
 * demo-failsafe keyframe reveals it after 3s if that chunk never runs (WR-02).
 * The card has no width cap of its own: it fills the hero's centred aside wrapper,
 * so below lg it and its bubbles form one centred block (G-06-2 Fix R2).
 */
export function HeroDemo({ locale, labels }: { locale: Locale; labels: HeroDemoLabels }) {
  const content = DEMO_CONTENT[locale];

  return (
    <Card
      data-demo-root=""
      className="group/demo relative z-10 w-full min-h-75 max-w-none gap-4 bg-card px-4 shadow-(--shadow-lift) ring-2 ring-border lg:min-h-104 lg:gap-6 lg:px-6 lg:[--card-spacing:--spacing(6)]"
    >
      <div className="flex items-center justify-between">
        <p className="text-base font-semibold">{labels.passageLabel}</p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          data-demo-toggle=""
          data-state="playing"
          data-label-pause={labels.pause}
          data-label-play={labels.play}
          aria-label={labels.pause}
          disabled
          className="invisible motion-reduce:hidden"
        >
          <Pause aria-hidden="true" className="group-data-[state=paused]/button:hidden" />
          <Play aria-hidden="true" className="hidden group-data-[state=paused]/button:block" />
        </Button>
      </div>
      <div
        role="img"
        aria-label={labels.alt}
        data-demo-mock=""
        className="flex flex-col gap-4 motion-safe:invisible motion-safe:animate-demo-failsafe motion-safe:group-data-[demo-state=ready]/demo:visible lg:gap-6"
      >
        <div aria-hidden="true" className="flex flex-col gap-4 lg:gap-6">
          <DemoPassage content={content} />
          <DemoCard content={content} savedLabel={labels.saved} />
        </div>
      </div>
      <noscript>
        <style>{"[data-demo-mock],[data-demo-card]{visibility:visible !important}"}</style>
      </noscript>
    </Card>
  );
}
