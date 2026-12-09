import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Blob } from "@/features/illustration/Blob";
import { MarkerStroke } from "@/features/illustration/MarkerStroke";
import { Mascot } from "@/features/illustration/Mascot";
import { WordBubble } from "@/features/illustration/WordBubble";
import { ILLUSTRATION_WORDS } from "@/features/illustration/illustration-words";
import { splitHeroTitle, splitHeroUnits } from "./hero-words";

/**
 * Where each of the five hero bubbles sits (UI-SPEC Hero bubbles). The first two also
 * show below lg, in the 48px gap above the demo; the other three are lg-only. From lg
 * they hang on the top and bottom edges of the demo frame, overlapping it by at most
 * 16px and keeping clear of the Pause button (top right corner) and of the text column.
 * `depth` feeds the data-parallax wrappers used by the scroll scene.
 */
const HERO_BUBBLES = [
  { depth: "0.2", place: "-top-11 left-2 lg:-top-7 lg:left-[40%]" },
  { depth: "0.1", place: "-top-11 right-2 lg:-top-7 lg:right-14" },
  { depth: "0.3", place: "hidden lg:block lg:-bottom-7 lg:left-8" },
  { depth: "0.15", place: "hidden lg:block lg:-bottom-7 lg:left-[46%]" },
  { depth: "0.35", place: "hidden lg:block lg:-bottom-7 lg:right-10" },
] as const;

/**
 * The hero mascot's two paws (G-06-3 follow-up #6). They sit 8px above to 8px below the
 * demo card's top edge, under the 112px mascot's cheeks (x 19 to 30 and 82 to 93, inside
 * its body's x 7 to 105), so the mascot grips the edge it peeks over and no sliver of a
 * cheek shows beside a paw. Indigo like the body, with a white outline that separates them
 * from it and two short finger lines. Static, decorative, server-safe, no GSAP.
 */
function MascotPaws() {
  return (
    <svg viewBox="0 0 112 16" width={112} height={16} aria-hidden="true" focusable="false" className="block">
      {[14, 78].map((x) => (
        <g key={x}>
          <rect x={x} y={0.75} width={20} height={14.5} rx={6} className="fill-primary stroke-primary-foreground" strokeWidth={1.5} />
          <path d={`M${x + 7} 9.5V13.5M${x + 13} 9.5V13.5`} className="fill-none stroke-primary-foreground" strokeWidth={1.5} strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Landing hero (PUB-01, D-01, D-03, D-22, D-31). Server component: the h1, tagline
 * and CTAs are server-rendered and visible at first paint, so LCP does not wait for
 * any animation code (D-15). The h1 is split on the server into word spans and, for
 * English and Chinese, one aria-hidden span per code point; its aria-label carries
 * the title. Only those units bounce once after hydration (HeroWordsMotion, transform
 * only). The tagline and the CTAs never move. The aside slot holds the hero demo,
 * framed by five decorative word bubbles that pop and float once (HeroWordsMotion).
 *
 * Layout (G-06-3.5, D-30): the section clips only the x axis, so nothing above the
 * hero clips vertically (the mascot and the ride of later plans need it). The
 * full-width [data-hero-pin] wrapper fills the first screen below the header and strip
 * through the CSS-only hero-fit variant and centres the content; elsewhere it is its
 * natural height. The two blobs sit in one aria-hidden clip layer inside that wrapper,
 * aligned to the centred container: coral bottom left under the CTAs, violet behind the
 * demo card, so no decoration sits behind the headline, tagline or CTAs. Below lg the
 * demo and its two bubbles share one centred 576px wrapper, so the bubbles sit on the
 * card's corners; from lg the wrapper fills its grid column.
 *
 * Mascot (D-37 M3): from lg the 112px mascot sits in the aside wrapper behind the demo card (the
 * card is `relative z-10`), so its brows and eyes peek above the card's top edge, clear of the
 * text column. It sits 60px above the card so the eyes clear the edge by about 5px while the
 * smile stays behind the card's 2px ring. Two static paws ([data-hero-mascot-paws], z-20, a
 * sibling because the mascot's z-0 wrapper is its own stacking context) grip the card's top
 * edge in front of it, so the cut reads as a deliberate peek, not a clip (G-06-3 follow-up #6).
 * Both are aria-hidden and pointer-events-none; MascotMotion gives the mascot life after the
 * headline entrance. The signup CTA carries data-hero-cta, the mascot's wow trigger.
 *
 * The bubbles are z-20, above the z-10 demo card, so a bubble hanging on the card's edge is
 * never half hidden behind it (follow-up #2). The decoration clip layer fades out over its
 * bottom 80px, so the coral blob dissolves into the hero's bottom edge instead of being cut
 * flat by it (follow-up #3); the mask sits on the layer, so a scroll offset on a blob wrapper
 * can never move the fade line away from the edge.
 */
export function Hero({
  locale,
  title,
  tagline,
  ctaLabel,
  loginLabel,
  aside,
}: {
  locale: string;
  title: string;
  tagline: string;
  ctaLabel: string;
  loginLabel: string;
  aside?: ReactNode;
}) {
  const segments = splitHeroTitle(title, locale);
  const lastWord = segments.map((segment) => segment.word).lastIndexOf(true);

  return (
    <section className="relative isolate overflow-x-clip">
      <div
        data-hero-pin=""
        className="relative w-full hero-fit:flex hero-fit:min-h-[calc(100svh-6rem)] hero-fit:items-center"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-clip mask-[linear-gradient(to_bottom,#000_calc(100%-5rem),transparent)]"
        >
          <div className="relative mx-auto h-full max-w-6xl">
            <div
              aria-hidden="true"
              data-parallax="0.15"
              className="pointer-events-none absolute -left-24 -bottom-12"
            >
              <Blob tint="coral" size={224} />
            </div>
            <div
              aria-hidden="true"
              data-parallax="0.25"
              className="pointer-events-none absolute -right-20 bottom-8 lg:-right-16 lg:bottom-auto lg:top-10"
            >
              <Blob tint="violet" size={320} />
            </div>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <h1
                aria-label={title}
                className="font-heading text-balance text-display font-semibold leading-[1.25] tracking-normal [&:lang(vi)]:leading-[1.375]"
              >
                {segments.map((segment, index) =>
                  segment.word ? (
                    <span
                      key={index}
                      data-hero-word=""
                      {...(index === lastWord ? { "data-hero-accent": "" } : {})}
                      className={index === lastWord ? "relative inline-block" : "inline-block"}
                    >
                      {index === lastWord ? (
                        <MarkerStroke className="absolute inset-x-0 bottom-1 -z-10" />
                      ) : null}
                      {locale === "vi"
                        ? segment.text
                        : splitHeroUnits(segment.text, locale).map((unit, unitIndex) => (
                            <span key={unitIndex} data-hero-char="" aria-hidden="true" className="inline-block">
                              {unit}
                            </span>
                          ))}
                    </span>
                  ) : (
                    segment.text
                  ),
                )}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-6 text-muted-foreground">{tagline}</p>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button asChild size="lg" className="h-11 md:h-9">
                  <Link href={`/${locale}/signup`} data-hero-cta="">
                    {ctaLabel}
                  </Link>
                </Button>
                <Button asChild variant="link">
                  <Link href={`/${locale}/sign-in`}>{loginLabel}</Link>
                </Button>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
              <div
                aria-hidden="true"
                data-hero-mascot=""
                className="pointer-events-none absolute -top-15 left-8 z-0 hidden lg:block"
              >
                <Mascot size={112} mood="hello" />
              </div>
              <div
                aria-hidden="true"
                data-hero-mascot-paws=""
                className="pointer-events-none absolute -top-2 left-8 z-20 hidden lg:block"
              >
                <MascotPaws />
              </div>
              {HERO_BUBBLES.map((bubble, index) => {
                const word = ILLUSTRATION_WORDS[index]!;
                return (
                  <div
                    key={word.text}
                    aria-hidden="true"
                    data-parallax={bubble.depth}
                    className={`pointer-events-none absolute z-20 ${bubble.place}`}
                  >
                    <div data-hero-bubble="">
                      <WordBubble tint={word.tint} word={word.text} lang={word.lang} />
                    </div>
                  </div>
                );
              })}
              {aside}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
