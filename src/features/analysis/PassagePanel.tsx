"use client";

import { memo, useCallback, useMemo, useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CefrLegend } from "./CefrLegend";
import { isCommonWord, isName } from "./entryKinds";
import { hasLevels, levelDisplay, resultLevelScale } from "./levels";
import { buildSegments } from "./segments";
import type { AnalysisEntry, AnalysisResult, Level } from "./types";
import { WordDetailStrip } from "./WordDetailStrip";
import type { ActiveWord } from "./WordDetailStrip";

/**
 * Every class a passage word can carry, as full literals so Tailwind generates
 * them. No state changes the font weight inside the passage (D-09).
 */
export const PASSAGE_WORD_CLASSES = {
  base: "rounded-sm px-1 py-0.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/80",
  stop: "underline decoration-1 decoration-dotted decoration-muted-foreground underline-offset-4",
  /** A name of a person, place, organization or brand: dashed and muted, never a level colour (G-05-1b). */
  name: "underline decoration-1 decoration-dashed decoration-muted-foreground underline-offset-4",
  selected: "ring-1 ring-primary bg-primary/10 hover:bg-primary/10",
  /**
   * A vocabulary word with no stored level (word levels off, G-05-12). A solid
   * muted 2px mark, never a level colour; it differs from the dotted common-word
   * and dashed name marks by stroke.
   */
  neutral: "underline decoration-2 decoration-muted-foreground underline-offset-4",
  /** Saved or already saved: filled, underline kept, text stays foreground. Dropped while selected. */
  saved: "bg-muted hover:bg-muted",
  /** While a save is in flight; no opacity so text keeps full contrast. */
  disabled: "pointer-events-none",
  level: {
    A1: "underline decoration-2 underline-offset-4 decoration-cefr-a1",
    A2: "underline decoration-2 underline-offset-4 decoration-cefr-a2",
    B1: "underline decoration-2 underline-offset-4 decoration-cefr-b1",
    B2: "underline decoration-2 underline-offset-4 decoration-cefr-b2",
    C1: "underline decoration-2 underline-offset-4 decoration-cefr-c1",
    C2: "underline decoration-2 underline-offset-4 decoration-cefr-c2",
    // HSK stages share the CEFR band tokens: 1-3 band a, 4-6 band b, 7-9 band c.
    hsk1: "underline decoration-2 underline-offset-4 decoration-cefr-a2",
    hsk2: "underline decoration-2 underline-offset-4 decoration-cefr-a2",
    hsk3: "underline decoration-2 underline-offset-4 decoration-cefr-a2",
    hsk4: "underline decoration-2 underline-offset-4 decoration-cefr-b2",
    hsk5: "underline decoration-2 underline-offset-4 decoration-cefr-b2",
    hsk6: "underline decoration-2 underline-offset-4 decoration-cefr-b2",
    "hsk7-9": "underline decoration-2 underline-offset-4 decoration-cefr-c2",
  } satisfies Record<Level, string>,
};

const NO_IDS: ReadonlySet<number> = new Set();

/** How a passage word is marked: a level underline, the common-word dots, or the name dashes. */
type WordKind = "word" | "common" | "name";

function wordKind(entry: AnalysisEntry | undefined): WordKind {
  if (!entry) return "word";
  if (isName(entry)) return "name";
  return isCommonWord(entry) ? "common" : "word";
}

const KIND_CLASSES: Record<Exclude<WordKind, "word">, string> = {
  common: PASSAGE_WORD_CLASSES.stop,
  name: PASSAGE_WORD_CLASSES.name,
};

function wordClassName(
  level: Level | null,
  kind: WordKind,
  selected: boolean,
  saved: boolean,
  disabled: boolean,
): string {
  return [
    PASSAGE_WORD_CLASSES.base,
    kind !== "word"
      ? KIND_CLASSES[kind]
      : level === null
        ? PASSAGE_WORD_CLASSES.neutral
        : PASSAGE_WORD_CLASSES.level[level],
    selected ? PASSAGE_WORD_CLASSES.selected : "",
    // The selected treatment wins over the muted fill (the state stays in the label).
    saved && !selected ? PASSAGE_WORD_CLASSES.saved : "",
    disabled ? PASSAGE_WORD_CLASSES.disabled : "",
  ]
    .filter(Boolean)
    .join(" ");
}

type WordButtonProps = {
  text: string;
  entryId: number;
  start: number;
  label: string;
  level: Level | null;
  kind: WordKind;
  selected: boolean;
  /** Saved this visit or already in the chosen collection: muted fill, still a toggle (D-10). */
  saved: boolean;
  /** A save is in flight: every word ignores clicks (the only locked state). */
  disabled: boolean;
  tabStop: boolean;
  onToggle: (entryId: number) => void;
};

/**
 * One recognized word. Memoized: a passage can hold several hundred of these.
 * Hover, focus and key handling are delegated to the group, so a word carries
 * only its own click.
 */
const WordButton = memo(function WordButton({
  text,
  entryId,
  start,
  label,
  level,
  kind,
  selected,
  saved,
  disabled,
  tabStop,
  onToggle,
}: WordButtonProps) {
  // aria-disabled, not disabled: the word keeps focus and its roving tab stop.
  const locked = disabled;

  return (
    <button
      type="button"
      data-entry-id={entryId}
      data-start={start}
      aria-label={label}
      aria-pressed={selected}
      aria-disabled={locked || undefined}
      tabIndex={tabStop ? 0 : -1}
      onClick={locked ? undefined : () => onToggle(entryId)}
      className={wordClassName(level, kind, selected, saved, disabled)}
    >
      {text}
    </button>
  );
});

type PassagePanelProps = {
  result: AnalysisResult;
  selected: ReadonlySet<number>;
  /** Entry ids saved to the chosen collection this visit. */
  savedIds?: ReadonlySet<number>;
  /** Entry ids already in the chosen collection before this visit's saves. */
  alreadyIds?: ReadonlySet<number>;
  /** The chosen collection's display name, for the strip hints. */
  collectionName?: string | null;
  /** True while a save is in flight. */
  disabled?: boolean;
  onToggle: (entryId: number) => void;
};

type WordTarget = { entryId: number; start: number; word: string };

/** The word button an event came from, if any. */
function wordFrom(target: EventTarget): WordTarget | null {
  if (!(target instanceof Element)) return null;

  const button = target.closest<HTMLButtonElement>("button[data-entry-id]");
  if (!button) return null;

  return {
    entryId: Number(button.dataset.entryId),
    start: Number(button.dataset.start),
    word: button.textContent ?? "",
  };
}

/**
 * The scanned passage with every recognized word as a toggle button. Passage
 * text and word labels are rendered as React text and attributes only, never
 * as HTML (T-02-14). The words form one Tab stop with roving focus (D-09).
 */
export function PassagePanel({
  result,
  selected,
  savedIds = NO_IDS,
  alreadyIds = NO_IDS,
  collectionName = null,
  disabled = false,
  onToggle,
}: PassagePanelProps) {
  const t = useTranslations("analysis");
  const { text, occurrences, entries, targetLanguage } = result;

  // The legend scale follows the stored values, not the learner's target.
  const levelScale = useMemo(() => resultLevelScale(entries), [entries]);
  const showLevels = useMemo(() => hasLevels(entries), [entries]);
  const hasName = useMemo(() => entries.some(isName), [entries]);
  const segments = useMemo(() => buildSegments(text, occurrences), [text, occurrences]);
  const firstStart = useMemo(() => {
    const first = segments.find((segment) => segment.kind === "word");
    return first?.kind === "word" ? first.start : null;
  }, [segments]);

  const [active, setActive] = useState<ActiveWord | null>(null);
  const [focusedStart, setFocusedStart] = useState<number | null>(null);
  const tabStopStart = focusedStart ?? firstStart;

  const activate = useCallback(
    (target: WordTarget | null) => {
      const entry = target ? entries[target.entryId] : undefined;
      if (target && entry) setActive({ word: target.word, entry });
    },
    [entries],
  );

  const handleFocus = (event: FocusEvent<HTMLElement>) => {
    const target = wordFrom(event.target);
    if (!target) return;

    setFocusedStart(target.start);
    activate(target);
  };

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (wordFrom(event.target)) setActive(null);
  };

  const handlePointerOver = (event: PointerEvent<HTMLElement>) => activate(wordFrom(event.target));

  const handlePointerOut = (event: PointerEvent<HTMLElement>) => {
    // A touch tap leaves the last tapped word in the strip; only a mouse clears it.
    if (event.pointerType === "mouse" && wordFrom(event.target)) setActive(null);
  };

  const handleClick = (event: MouseEvent<HTMLElement>) => activate(wordFrom(event.target));

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const current = wordFrom(event.target);
    if (!current) return;

    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-entry-id]"),
    );
    const index = buttons.findIndex((button) => button === event.target);
    let next = index;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = Math.min(index + 1, buttons.length - 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = Math.max(index - 1, 0);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = buttons.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <Card data-motion="result-panel">
      <CardHeader>
        <CardTitle className="text-base font-semibold">{t("passage")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 overflow-x-hidden lg:max-h-[calc(100dvh-18rem)] lg:overflow-y-auto">
        <CefrLegend scale={levelScale} showName={hasName} showLevels={showLevels} />
        <WordDetailStrip
          active={active}
          levels={showLevels}
          state={
            active
              ? savedIds.has(active.entry.id)
                ? "saved"
                : alreadyIds.has(active.entry.id)
                  ? "already"
                  : null
              : null
          }
          collectionName={collectionName}
        />
        <div className="relative">
          <p
            lang={targetLanguage}
            role="group"
            aria-label={t("passage")}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onPointerOver={handlePointerOver}
            onPointerOut={handlePointerOut}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
            className={`whitespace-pre-wrap break-words text-base ${
              targetLanguage === "zh" ? "leading-7" : "leading-6"
            }`}
          >
            {segments.map((segment) => {
              if (segment.kind === "text") return segment.text;

              const entry = entries[segment.entryId];
              const stateLabel = savedIds.has(segment.entryId)
                ? t("badgeSaved")
                : alreadyIds.has(segment.entryId)
                  ? t("badgeAlready")
                  : null;
              const kind = wordKind(entry);
              // A name is announced as a name, with no part of speech or level; a word with no level omits it.
              const baseLabel = !entry
                ? segment.text
                : kind === "name"
                  ? t("nameLabel", { word: segment.text })
                  : entry.cefr === null
                    ? t("wordLabelNoLevel", { word: segment.text, pos: t(`posName.${entry.pos}`) })
                    : t("wordLabel", {
                        word: segment.text,
                        pos: t(`posName.${entry.pos}`),
                        level: levelDisplay(entry.cefr),
                      });
              // State is never color-only: the muted fill is mirrored in the accessible name.
              const label = stateLabel ? `${baseLabel}, ${stateLabel}` : baseLabel;

              return (
                <WordButton
                  key={segment.start}
                  text={segment.text}
                  entryId={segment.entryId}
                  start={segment.start}
                  label={label}
                  level={entry?.cefr ?? null}
                  kind={kind}
                  selected={selected.has(segment.entryId)}
                  saved={savedIds.has(segment.entryId) || alreadyIds.has(segment.entryId)}
                  disabled={disabled}
                  tabStop={segment.start === tabStopStart}
                  onToggle={onToggle}
                />
              );
            })}
          </p>
          {/* Empty at rest; the motion layer only ever adds highlight rects here. */}
          <div
            aria-hidden="true"
            data-motion-overlay=""
            className="pointer-events-none absolute inset-0 overflow-hidden"
          />
        </div>
      </CardContent>
    </Card>
  );
}
