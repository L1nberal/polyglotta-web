"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { CollectionChoice } from "./CollectionChoiceContext";
import { CollectionSelect } from "./CollectionSelect";
import type { SaveOutcome } from "./useSaveWords";

type SelectionBarProps = {
  count: number;
  pending: boolean;
  /** The collection choice; null outside the provider (no Save to group, Save disabled). */
  choice: CollectionChoice | null;
  outcome: SaveOutcome | null;
  errorCode: string | null;
  onSelectCollection: (id: string) => void;
  onNewCollection: () => void;
  onClear: () => void;
  onSave: () => void;
};

/**
 * Sticky bar at the bottom of the result view: the live selection count, the
 * result of the last save, the Save to select, Clear selection and the one
 * filled Save words button.
 */
export function SelectionBar({
  count,
  pending,
  choice,
  outcome,
  errorCode,
  onSelectCollection,
  onNewCollection,
  onClear,
  onSave,
}: SelectionBarProps) {
  const t = useTranslations("analysis");
  const collectionsT = useTranslations("collections");
  const authT = useTranslations("auth");
  const locale = useLocale();

  /** Catalog copy for a save failure code; never raw API text. */
  function saveErrorText(code: string): string {
    switch (code) {
      case "ANALYSIS_NOT_FOUND":
        return t("errors.expired");
      case "ANALYSIS_CHANGED":
        return t("errors.changed");
      case "COLLECTION_NOT_FOUND":
        return t("errors.collectionGone");
      case "COLLECTION_RATE_LIMITED":
        return collectionsT("errors.rateLimited");
      case "CARD_LIMIT_REACHED":
        return collectionsT("errors.cardLimitReached");
      default:
        return t("errors.saveFailed");
    }
  }

  const outcomeCollection = outcome
    ? choice?.collections?.find((collection) => collection.id === outcome.collectionId)
    : undefined;
  const canSave = count > 0 && !pending && choice !== null && choice.selected !== null;

  return (
    <div className="sticky bottom-0 border-t bg-card px-6 py-4">
      <div className="mx-auto flex max-w-6xl flex-col gap-x-4 gap-y-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p role="status" className="text-sm text-foreground">
            {t("selectedCount", { count })}
          </p>
          {/* The live region is always mounted so the outcome is announced. */}
          <div className="flex items-start gap-2">
            <div role="status" className="flex flex-col gap-1 text-sm text-foreground">
              {outcome && outcomeCollection && choice ? (
                <>
                  <p className="break-words">
                    {t("saveSuccess", {
                      saved: outcome.saved,
                      collection: choice.nameOf(outcomeCollection),
                    })}
                  </p>
                  {outcome.extra > 0 ? (
                    <p className="break-words">{t("saveAddedExtra", { count: outcome.extra })}</p>
                  ) : null}
                  <Link
                    href={`/${locale}/collections/${outcome.collectionId}`}
                    className="w-fit rounded-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/80"
                  >
                    {t("viewSaved")}
                  </Link>
                </>
              ) : null}
            </div>
            {outcome && outcomeCollection && choice ? (
              <Check
                aria-hidden="true"
                data-motion="save-check"
                className="mt-0.5 size-4 shrink-0 text-foreground"
              />
            ) : null}
          </div>
          {errorCode ? (
            <p role="alert" className="break-words text-sm text-destructive">
              {saveErrorText(errorCode)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
          {choice ? (
            <CollectionSelect
              choice={choice}
              disabled={pending}
              onSelect={onSelectCollection}
              onNewCollection={onNewCollection}
            />
          ) : null}
          <div className="flex items-center gap-2 max-sm:w-full">
            {count > 0 ? (
              <Button type="button" variant="ghost" disabled={pending} onClick={onClear}>
                {t("clearSelection")}
              </Button>
            ) : null}
            <Button
              type="button"
              size="lg"
              data-tour="save"
              className="max-md:h-11 max-sm:flex-1"
              disabled={!canSave}
              onClick={onSave}
            >
              {pending ? authT("pending") : t("save", { count })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
