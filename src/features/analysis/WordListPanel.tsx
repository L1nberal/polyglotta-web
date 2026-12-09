"use client";

import { memo, useId, useMemo } from "react";
import { Check, Circle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "cn";
import { CefrBadge } from "./CefrBadge";
import { isCommonWord, isName, isVocabularyWord } from "./entryKinds";
import { levelDisplay } from "./levels";
import { POS_ORDER } from "./types";
import type { AnalysisEntry, Pos } from "./types";

const NO_IDS: ReadonlySet<number> = new Set();

type WordRowProps = {
  entry: AnalysisEntry;
  /** A name shows no level badge and no meaning (G-05-1b). */
  kind: "word" | "name";
  /** The badge's accessible name; null when the entry has no level (word levels off, G-05-12). */
  levelLabel: string | null;
  selected: boolean;
  /** Saved to the chosen collection this visit ("saved") or already in it ("already"); never locks the row. */
  savedState: "saved" | "already" | null;
  /** A save is in flight: every row ignores clicks (the only locked state). */
  disabled: boolean;
  savedLabel: string;
  alreadyLabel: string;
  onToggle: (entryId: number) => void;
};

/**
 * One sense of one word, or one name, as a toggle button. Lemma, phonetic and
 * meaning come from the model and are rendered as React text only (T-02-30).
 * Memoized: lists reach 400 rows.
 */
const WordRow = memo(function WordRow({
  entry,
  kind,
  levelLabel,
  selected,
  savedState,
  disabled,
  savedLabel,
  alreadyLabel,
  onToggle,
}: WordRowProps) {
  const meaningId = useId();
  const Indicator = selected ? Check : Circle;
  // Saved and Already saved rows stay toggles (D-10: saving one adds an extra card); only a
  // save in flight locks. aria-disabled, not disabled: the row keeps focus and its tab order.
  const locked = disabled;
  const isNameRow = kind === "name";
  const meaning = isNameRow ? null : entry.meaning;
  // A name never shows a level; neither does a word whose level is off (G-05-12).
  const badgeLevel = isNameRow || levelLabel === null ? null : entry.cefr;

  return (
    <li data-motion="word-row" className="rounded-lg">
      <button
        type="button"
        aria-pressed={selected}
        aria-disabled={locked || undefined}
        aria-describedby={meaning ? meaningId : undefined}
        onClick={locked ? undefined : () => onToggle(entry.id)}
        className={cn(
          "flex min-h-11 w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/80",
          selected ? "border-primary bg-primary/10" : !locked && "hover:border-foreground/40",
          // No opacity: a disabled row keeps full text contrast.
          disabled && "pointer-events-none",
        )}
      >
        <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-1">
          <Indicator
            aria-hidden="true"
            data-motion={selected ? "row-check" : undefined}
            className={cn("size-4 shrink-0", selected ? "text-foreground" : "text-muted-foreground")}
          />
          <span data-lemma className="min-w-0 break-words text-sm font-semibold">
            {entry.lemma}
          </span>
          {entry.phonetic ? (
            <span data-phonetic className="min-w-0 break-words text-sm text-muted-foreground">
              {entry.phonetic}
            </span>
          ) : null}
          {badgeLevel !== null && levelLabel !== null ? (
            <CefrBadge level={badgeLevel} label={levelLabel} className="ml-auto" />
          ) : null}
          {savedState !== null ? (
            <Badge variant="secondary" className={badgeLevel === null ? "ml-auto" : undefined}>
              {savedState === "saved" ? savedLabel : alreadyLabel}
            </Badge>
          ) : null}
        </span>
        {meaning ? (
          <span id={meaningId} data-meaning className="break-words text-sm text-muted-foreground">
            {meaning}
          </span>
        ) : null}
      </button>
    </li>
  );
});

type WordListPanelProps = {
  entries: AnalysisEntry[];
  selected: ReadonlySet<number>;
  savedIds?: ReadonlySet<number>;
  alreadyIds?: ReadonlySet<number>;
  /** True while a save is in flight. */
  disabled?: boolean;
  onToggle: (entryId: number) => void;
};

/**
 * The Words panel: vocabulary senses grouped by part of speech in a fixed order
 * (SCAN-05), then a Names group (G-05-1b). Stopwords never appear here but stay
 * in the passage (D-04); names are never counted as words.
 */
export function WordListPanel({
  entries,
  selected,
  savedIds = NO_IDS,
  alreadyIds = NO_IDS,
  disabled = false,
  onToggle,
}: WordListPanelProps) {
  const t = useTranslations("analysis");

  const groups = useMemo(() => {
    const buckets = new Map<Pos, AnalysisEntry[]>();

    for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
      if (!isVocabularyWord(entry)) continue;
      const bucket = buckets.get(entry.pos);
      if (bucket) bucket.push(entry);
      else buckets.set(entry.pos, [entry]);
    }

    return POS_ORDER.flatMap((pos) => {
      const rows = buckets.get(pos);
      return rows ? [{ pos, rows }] : [];
    });
  }, [entries]);

  const count = groups.reduce((total, group) => total + group.rows.length, 0);

  // Names get their own group after the part-of-speech groups, in first-occurrence order.
  const names = useMemo(() => entries.filter(isName).sort((a, b) => a.id - b.id), [entries]);

  // Stopwords never sit in the POS groups; once selected they surface here so
  // they can be deselected from the list (SCAN-07). A name is never a common word.
  const selectedCommon = useMemo(
    () =>
      entries
        .filter((entry) => isCommonWord(entry) && selected.has(entry.id))
        .sort((a, b) => a.id - b.id),
    [entries, selected],
  );

  const renderRow = (entry: AnalysisEntry) => (
    <WordRow
      key={entry.id}
      entry={entry}
      kind={isName(entry) ? "name" : "word"}
      levelLabel={entry.cefr === null ? null : t("cefrLabel", { level: levelDisplay(entry.cefr) })}
      selected={selected.has(entry.id)}
      savedState={savedIds.has(entry.id) ? "saved" : alreadyIds.has(entry.id) ? "already" : null}
      disabled={disabled}
      savedLabel={t("badgeSaved")}
      alreadyLabel={t("badgeAlready")}
      onToggle={onToggle}
    />
  );

  return (
    <Card data-tour="words">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
          <span>{t("words")}</span>
          <span className="font-sans text-sm font-normal text-muted-foreground">
            {t("wordsCount", { count })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6 overflow-x-hidden lg:max-h-[calc(100dvh-18rem)] lg:overflow-y-auto">
        {count === 0 && names.length === 0 ? (
          <div className="flex flex-col gap-2 py-12 text-center">
            <h3 className="text-sm font-semibold">{t("emptyWordsTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("emptyWordsBody")}</p>
          </div>
        ) : (
          groups.map(({ pos, rows }) => (
            <section key={pos} className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-foreground">{t(`pos.${pos}`)}</h3>
              <ul className="flex flex-col gap-2">{rows.map(renderRow)}</ul>
            </section>
          ))
        )}
        {names.length > 0 ? (
          <section className="flex flex-col gap-4">
            <h3 className="text-sm font-semibold text-foreground">{t("namesGroup")}</h3>
            <ul className="flex flex-col gap-2">{names.map(renderRow)}</ul>
          </section>
        ) : null}
        {selectedCommon.length > 0 ? (
          <section className="flex flex-col gap-4">
            <h3 className="text-sm font-semibold text-foreground">{t("pos.selectedCommon")}</h3>
            <ul className="flex flex-col gap-2">{selectedCommon.map(renderRow)}</ul>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
