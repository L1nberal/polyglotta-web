import { BookOpenText, CirclePlay, Languages, Layers, Repeat } from "lucide-react";
import { Card } from "@/components/ui/card";
import { WaveDivider } from "@/features/illustration/WaveDivider";

type Feature = { title: string; body: string };

/** Fixed order: meanings, youtube, collections, srs, languages. */
const ICONS = [BookOpenText, CirclePlay, Layers, Repeat, Languages];

/** Icon chip colours in card order: coral, violet, sun, teal, coral (tint behind, ink on top). */
const CHIPS = [
  "bg-coral-tint text-coral-ink",
  "bg-violet-tint text-violet-ink",
  "bg-sun-tint text-sun-ink",
  "bg-teal-tint text-teal-ink",
  "bg-coral-tint text-coral-ink",
];

/** Column spans per card: 6 tracks at lg, 2 columns at sm with the fifth card spanning both. */
const SPANS = [
  "lg:col-span-2",
  "lg:col-span-2",
  "lg:col-span-2",
  "lg:col-span-3",
  "sm:col-span-2 lg:col-span-3",
];

/**
 * "What you get": five feature cards on a violet band under a wave (PUB-01, D-02, D-21, D-22).
 * Cards are plain content, not links. The hover lift and chip tilt are CSS only (Tailwind's
 * translate / rotate / scale properties compose with GSAP's transform), and nothing is hidden in
 * CSS while waiting for the reveal, so crawlers and no-JS visitors see every card.
 */
export function FeatureGrid({ title, features }: { title: string; features: Feature[] }) {
  return (
    <section>
      <WaveDivider band="band-violet" />
      <div className="bg-band-violet">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 data-split-heading="" className="font-heading text-2xl font-semibold tracking-normal">
            {title}
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-6 lg:gap-6">
            {features.map((feature, index) => {
              const Icon = ICONS[index];
              return (
                <Card
                  key={feature.title}
                  data-reveal=""
                  className={`group gap-4 p-6 transition-[translate,rotate,scale] duration-200 ease-(--ease-pop) motion-safe:hover:-translate-y-1 ${SPANS[index] ?? ""}`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-12 items-center justify-center rounded-xl transition-[translate,rotate,scale] duration-200 ease-(--ease-pop) motion-safe:group-hover:rotate-6 motion-safe:group-hover:scale-110 motion-safe:hover:animate-wobble ${CHIPS[index] ?? CHIPS[0]}`}
                  >
                    <Icon aria-hidden="true" className="size-6" />
                  </span>
                  <h3 className="font-heading text-base font-semibold">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.body}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
