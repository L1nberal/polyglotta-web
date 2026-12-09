"use client";

import type { MouseEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DuplicateCard } from "./types";

type DuplicateWarningProps = {
  /** The newest card the API reports as a duplicate; null renders nothing. */
  existing: DuplicateCard | null;
  collectionId: string;
  locale: string;
  /** Activating the link: the dialog closes first, then the row is scrolled to and focused. */
  onView: (cardId: string) => void;
};

/**
 * The duplicate warning of the card form (D-10): neutral, not an error. A
 * `--muted` block with a foreground border, a TriangleAlert icon and a 600
 * heading, so it is not color-only and never red. The dialog mounts it inside
 * an always-present aria-live="polite" region (never role="alert") so the
 * warning is announced when it appears. All text is React text; the existing
 * meaning is clamped to three lines and long words wrap.
 */
export function DuplicateWarning({ existing, collectionId, locale, onView }: DuplicateWarningProps) {
  const t = useTranslations("collections");

  if (existing === null) return null;

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    // A real href keeps the link working without JS and in new tabs; a plain
    // click is taken over so the modal closes before the row is focused.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;

    event.preventDefault();
    onView(existing!.id);
  }

  return (
    <div className="rounded-lg border border-foreground/40 bg-muted p-4 text-foreground">
      <div className="flex items-start gap-2">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p className="min-w-0 break-words text-sm font-semibold">{t("cards.form.duplicateTitle")}</p>
      </div>
      <p className="mt-2 break-words text-sm">
        {t("cards.form.duplicateBody", { word: existing.word })}
      </p>
      {existing.meaning ? (
        <p className="mt-1 line-clamp-3 break-words text-sm">
          {t("cards.form.duplicateExisting", { meaning: existing.meaning })}
        </p>
      ) : null}
      <a
        href={`/${locale}/collections/${encodeURIComponent(collectionId)}#card-${existing.id}`}
        onClick={handleClick}
        className="mt-2 inline-flex items-center rounded-sm text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/80 max-md:min-h-11"
      >
        {t("cards.form.duplicateView")}
      </a>
    </div>
  );
}
