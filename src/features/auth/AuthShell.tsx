import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Blob } from "@/features/illustration/Blob";
import { ILLUSTRATION_WORDS } from "@/features/illustration/illustration-words";
import { Mascot } from "@/features/illustration/Mascot";
import { WordBubble } from "@/features/illustration/WordBubble";

// Three sample words (typed data, not catalog copy): vi sun, en teal, neutral coral.
const BUBBLES = [ILLUSTRATION_WORDS[0]!, ILLUSTRATION_WORDS[1]!, ILLUSTRATION_WORDS[3]!];

/**
 * Illustrated layout for sign-in and sign-up (D-21, D-24). From `lg` two columns:
 * a violet panel with blobs, the mascot and word bubbles beside the card. Below
 * `lg` the same decoration collapses to a compact cluster above the card. The
 * decoration is one aria-hidden block that never holds a field or a link, and the
 * card always sits on the page background, never on the band. A server-rendered
 * "back to home" link sits above the card (developer request at the 06-42 review);
 * a plain <a> with an inline SVG arrow (not next/link or lucide, both client modules) so
 * it adds no client JS to the auth routes.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const t = useTranslations("auth");

  return (
    <main className="min-h-screen overflow-x-clip bg-background lg:grid lg:grid-cols-2 lg:gap-6 lg:p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none relative flex flex-col items-center gap-4 px-6 pt-8 lg:justify-center lg:gap-8 lg:overflow-hidden lg:rounded-2xl lg:bg-band-violet lg:p-12"
      >
        <Blob tint="coral" size={320} className="absolute -left-24 -top-24 hidden lg:block" />
        <Blob tint="sun" size={256} className="absolute -bottom-20 -right-16 hidden lg:block" />

        <div data-motion="auth-mascot" className="relative">
          <Mascot mood="hello" size={128} className="size-24 lg:size-32" />
        </div>

        <div className="relative flex flex-wrap items-center justify-center gap-x-3 gap-y-4 pb-2 lg:flex-col lg:gap-6 lg:pb-0">
          {BUBBLES.map((word, index) => (
            <span
              key={word.text}
              data-motion="auth-bubble"
              className={`inline-flex ${index === 1 ? "lg:translate-x-8" : index === 2 ? "lg:-translate-x-6" : ""}`.trim()}
            >
              <WordBubble tint={word.tint} word={word.text} lang={word.lang} height={48} />
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center justify-center gap-6 px-6 py-8 lg:py-12">
        <div className="w-full max-w-md">
          <a
            href={`/${locale}`}
            data-auth-home=""
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 -ml-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/80"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4">
              <path d="m12 19-7-7 7-7M19 12H5" />
            </svg>
            {t("backHome")}
          </a>
        </div>
        {children}
      </div>
    </main>
  );
}
