import { Badge } from "@/components/ui/badge";
import { Sparkle } from "@/features/illustration/Sparkle";
import type { DemoContent } from "./demo-content";

/** Flashcard mock for the hero demo: the selected word, saved (PUB-01, D-01). */
export function DemoCard({ content, savedLabel }: { content: DemoContent; savedLabel: string }) {
  const { card } = content;

  return (
    <div
      data-demo-card=""
      className="flex min-h-44 flex-col gap-2 rounded-xl border p-4 will-change-transform lg:min-h-52 lg:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <span lang={card.exampleLang} className="text-base font-semibold lg:text-2xl">
          {card.word}
        </span>
        <span className="relative inline-flex">
          <Badge variant="secondary" data-demo-saved="">
            {savedLabel}
          </Badge>
          <Sparkle data-demo-spark="" size={16} className="absolute -top-3 -left-3 opacity-0" />
          <Sparkle data-demo-spark="" size={16} tone="coral" className="absolute -top-4 right-2 opacity-0" />
          <Sparkle data-demo-spark="" size={16} tone="violet" className="absolute -right-1 -bottom-3 opacity-0" />
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        {card.phonetic} · {card.pos}
      </p>
      <p className="text-sm text-foreground">{card.meaning}</p>
      <p lang={card.exampleLang} className="text-base text-muted-foreground">
        {card.example}
      </p>
    </div>
  );
}
