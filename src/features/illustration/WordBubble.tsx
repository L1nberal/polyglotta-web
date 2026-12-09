import { cn } from "cn";
import type { BlobTint } from "./Blob";

const STYLE: Record<BlobTint, { bubble: string; tail: string; bar: string }> = {
  coral: { bubble: "bg-coral-tint text-coral-ink", tail: "fill-coral-tint", bar: "bg-coral-ink/30" },
  teal: { bubble: "bg-teal-tint text-teal-ink", tail: "fill-teal-tint", bar: "bg-teal-ink/30" },
  sun: { bubble: "bg-sun-tint text-sun-ink", tail: "fill-sun-tint", bar: "bg-sun-ink/30" },
  violet: {
    bubble: "bg-violet-tint text-violet-ink",
    tail: "fill-violet-tint",
    bar: "bg-violet-ink/30",
  },
};

/**
 * Rounded word bubble (rounded-xl, D-35) with a small tail (D-21). Server-safe and decorative: the root is
 * aria-hidden and pointer-events-none, the tail svg is not focusable, nothing has a
 * role. With `word` it prints the word (16px 600, in the ink of its tint) with its
 * `lang`; without it, two rounded-sm text bars. Landing and auth pages only.
 */
export function WordBubble({
  tint = "coral",
  word,
  lang,
  height = 40,
  className,
}: {
  tint?: BlobTint;
  word?: string;
  lang?: string;
  height?: 40 | 48;
  className?: string;
}) {
  const style = STYLE[tint];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none relative inline-flex items-center gap-2 rounded-xl px-4 motion-safe:hover:animate-wobble",
        height === 48 ? "h-12" : "h-10",
        style.bubble,
        className,
      )}
    >
      {word ? (
        <span lang={lang} className="whitespace-nowrap text-base font-semibold leading-6">
          {word}
        </span>
      ) : (
        <>
          <span className={cn("h-2 w-10 rounded-sm", style.bar)} />
          <span className={cn("h-2 w-6 rounded-sm", style.bar)} />
        </>
      )}
      <svg
        aria-hidden="true"
        focusable="false"
        width="14"
        height="10"
        viewBox="0 0 14 10"
        className={cn("pointer-events-none absolute -bottom-2 left-5", style.tail)}
      >
        <path d="M0 0H14L4 10Z" />
      </svg>
    </span>
  );
}
