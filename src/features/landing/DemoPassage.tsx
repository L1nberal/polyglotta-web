import { Fragment } from "react";
import { splitPassage, type DemoContent } from "./demo-content";

/** Punctuation at the very start of the text that follows a highlighted word. */
const LEADING_PUNCTUATION = /^[^\s\p{L}\p{N}]+/u;

/**
 * The demo passage in its finished state (D-01): three words carry a 2px muted
 * underline, one also has the selected look. The levels-off look of the product,
 * so no level colour and no badge. The scan line is present but invisible; the
 * motion module (plan 06-06) animates it through the data hooks.
 *
 * Clipping (D-28 #1, G-06-3.6): words carry no padding, so punctuation sits flush
 * ("coffee,"). The selected highlight reaches 4px past the word on each side (on the
 * spacing grid) and draws its ring inset at 70% indigo, so nothing paints outside its
 * own box and the ring stays above 3:1 on its fill; the block gives it 8px of side room
 * (px-2, cancelled by -mx-2) so a word that starts or ends a line is never cut by the
 * block's overflow clip, which exists only to cut the scan line.
 *
 * Room around the selected word (G-06-3 follow-up #4): the selected word alone takes a
 * 4px side margin (8px in a Chinese passage, which has no spaces), so the overlay's ring,
 * which reaches 4px past the word, keeps air from the neighbouring glyphs instead of
 * touching them. At a line start or end the ring still sits inside the block's 8px side
 * room.
 *
 * Punctuation right after a highlighted word ("coffee,", "park.", "散步。") is wrapped with
 * the word in a nowrap span, so it can never be left alone at the start of a line.
 *
 * Height (G-06-3.5 #2, follow-up #1): below lg the block reserves only 36px, the scan
 * line's own height (34px), so a 1-line passage leaves at most 12px under its text and a
 * longer passage sizes the block itself; from lg it reserves 88px for two large lines.
 * There is no dead gap above the flashcard.
 */
export function DemoPassage({ content }: { content: DemoContent }) {
  const segments = splitPassage(content.passage, content.words);
  const leading =
    content.passageLang === "zh" ? "leading-7 lg:leading-11" : "leading-6 lg:leading-10";
  const selectedRoom = content.passageLang === "zh" ? "mx-2" : "mx-1";

  return (
    <div className="relative -mx-2 min-h-9 overflow-hidden px-2 lg:min-h-22">
      <p lang={content.passageLang} className={`text-base lg:text-2xl ${leading}`}>
        {segments.map((segment, index) => {
          if (!segment.word) {
            // Punctuation glued to the previous word (below) is not repeated here.
            const text = segments[index - 1]?.word ? segment.text.replace(LEADING_PUNCTUATION, "") : segment.text;
            return text ? <span key={index}>{text}</span> : null;
          }
          const word = (
            <span
              data-demo-word=""
              className={
                segment.text === content.selected ? `relative inline-block ${selectedRoom}` : "relative inline-block"
              }
            >
              {segment.text === content.selected ? (
                <span
                  data-demo-selected=""
                  className="absolute -inset-x-1 inset-y-0.5 rounded-md bg-primary/12 ring-1 ring-inset ring-primary/70"
                />
              ) : null}
              <span data-demo-text="" className="relative inline-block">
                {segment.text}
              </span>
              <span
                data-demo-underline=""
                className="absolute inset-x-0 -bottom-0.5 h-0.5 origin-left rounded-full bg-muted-foreground/60"
              />
            </span>
          );
          // A highlighted word is an inline-block, so the browser may break the line right
          // after it and leave the punctuation that follows ("。", ".", ",") alone at the
          // start of the next line. The word and that punctuation never wrap apart.
          const next = segments[index + 1];
          const punctuation = next && !next.word ? next.text.match(LEADING_PUNCTUATION)?.[0] : undefined;
          return punctuation ? (
            <span key={index} className="whitespace-nowrap">
              {word}
              {punctuation}
            </span>
          ) : (
            <Fragment key={index}>{word}</Fragment>
          );
        })}
      </p>
      <div
        data-demo-scanline=""
        className="absolute inset-x-0 top-0 opacity-0 will-change-transform"
      >
        <div className="h-8 bg-linear-to-t from-primary/20 to-transparent" />
        <div className="h-0.5 bg-primary" />
      </div>
    </div>
  );
}
