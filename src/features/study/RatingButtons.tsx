"use client";

import { useEffect, useId, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import type { Rating } from "./types";

type RatingLabelKey = "again" | "hard" | "good" | "easy";

const RATINGS: Array<{ rating: Rating; labelKey: RatingLabelKey }> = [
  { rating: 1, labelKey: "again" },
  { rating: 2, labelKey: "hard" },
  { rating: 3, labelKey: "good" },
  { rating: 4, labelKey: "easy" },
];

/** Catalog key (study.rating.*) of a rating's label. */
export function ratingLabelKey(rating: Rating): RatingLabelKey {
  return RATINGS.find((entry) => entry.rating === rating)!.labelKey;
}

/** Elements whose digits are text, and dialogs that own the keyboard while open. */
const IGNORED_TARGETS =
  "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog']";

type RatingButtonsProps = {
  /** The confirmed or highlighted rating; its button is the one filled button. */
  selected: Rating | null;
  /** The rating pre-selected from the verdict (D-09), named in the suggested line. */
  suggested: Rating;
  /** True when Hard is suggested only because the hint was used on a correct answer (D-04). */
  hintNote: boolean;
  /** While a rating is being saved: aria-disabled, never the disabled attribute, so focus stays. */
  disabled: boolean;
  /** Keys 1-4 move the highlight; they never submit (D-11). */
  onSelect: (rating: Rating) => void;
  /** Called at once by a tap or click, or by Enter / Space on the focused button (D-11). */
  onConfirm: (rating: Rating) => void;
};

/**
 * Again / Hard / Good / Easy (D-08). Exactly one button can be filled. The
 * digit keys 1-4 only move the selection and the focus; Enter or Space on the
 * focused button (native activation) and a tap or click confirm it (D-11).
 * The document listener exists only while a rating can be chosen, and ignores
 * IME composition, key repeat, modifiers, text fields and open dialogs. Focus
 * moves to the pre-selected button in an effect after the first render, never
 * inside the Enter handler that submitted the answer, so that Enter can not
 * confirm the suggestion. The digit hint is shown from `md` up.
 */
export function RatingButtons({
  selected,
  suggested,
  hintNote,
  disabled,
  onSelect,
  onConfirm,
}: RatingButtonsProps) {
  const t = useTranslations("study");
  const labelId = useId();
  const buttons = useRef(new Map<Rating, HTMLButtonElement>());
  const firstSuggestion = useRef(suggested);

  useEffect(() => {
    buttons.current.get(firstSuggestion.current)?.focus();
  }, []);

  const wasDisabled = useRef(disabled);

  // A rating that was not saved re-enables the buttons: focus goes back to the selected one (D-21).
  useEffect(() => {
    if (wasDisabled.current && !disabled && selected !== null) {
      buttons.current.get(selected)?.focus();
    }

    wasDisabled.current = disabled;
  }, [disabled, selected]);

  useEffect(() => {
    if (disabled) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      if (event.target instanceof Element && event.target.closest(IGNORED_TARGETS)) {
        return;
      }

      const match = RATINGS.find(({ rating }) => String(rating) === event.key);

      if (!match) {
        return;
      }

      event.preventDefault();
      onSelect(match.rating);
      buttons.current.get(match.rating)?.focus();
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [disabled, onSelect]);

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="text-sm font-semibold">
        {t("rating.label")}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {RATINGS.map(({ rating, labelKey }) => {
          const label = t(`rating.${labelKey}`);

          return (
            <Button
              key={rating}
              ref={(node) => {
                if (node) {
                  buttons.current.set(rating, node);
                } else {
                  buttons.current.delete(rating);
                }
              }}
              type="button"
              variant={selected === rating ? "default" : "outline"}
              aria-pressed={selected === rating}
              aria-disabled={disabled}
              aria-label={t("rating.buttonLabel", { rating: label, key: rating })}
              className={cn("h-11 gap-2 motion-safe:active:scale-95", disabled && "pointer-events-none")}
              onKeyDown={(event) => {
                // A held Enter must never confirm a rating (it may be the answer's Enter still repeating).
                if (event.key === "Enter" && event.repeat) {
                  event.preventDefault();
                }
              }}
              onClick={() => {
                if (!disabled) {
                  onConfirm(rating);
                }
              }}
            >
              {label}
              <kbd className="hidden min-w-5 justify-center rounded-sm border border-current px-1 text-sm font-normal md:inline-flex">
                {rating}
              </kbd>
            </Button>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">
        {t("rating.suggested", { rating: t(`rating.${ratingLabelKey(suggested)}`) })}
      </p>
      {hintNote ? <p className="text-sm text-muted-foreground">{t("rating.hintNote")}</p> : null}
      <p className="hidden text-sm text-muted-foreground md:block">{t("rating.keys")}</p>
    </div>
  );
}
