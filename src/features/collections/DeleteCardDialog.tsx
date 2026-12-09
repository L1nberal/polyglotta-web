"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cardErrorKey } from "./collection-errors";
import { deleteCard } from "./collections-api";

type DeleteCardDialogProps = {
  collectionId: string;
  card: { id: string; word: string };
  /** Localized name of the collection (the default shows collections.defaultName). */
  collectionDisplayName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after the server confirmed the deletion; the dialog closes itself. */
  onDeleted: () => void;
  /**
   * The card (or its collection) was already deleted elsewhere. Called when the
   * learner dismisses the dialog, not before: refreshing while it is open would
   * drop the row hosting it and swallow the message.
   */
  onGone: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** Failures after which the list or page the dialog sits in is stale. */
const GONE_CODES = new Set(["CARD_NOT_FOUND", "COLLECTION_NOT_FOUND"]);

/**
 * Permanent card deletion confirmation (D-11, D-03). The title names the word
 * and the body the collection. "Keep card" (outline) has initial focus
 * (Radix AlertDialog) and comes first in DOM order; the destructive confirm is
 * filled bg-destructive with white text (4.77:1). While the request runs both
 * buttons are disabled and Escape is ignored; a failure stays in the dialog as
 * a role="alert" paragraph with catalog copy only (T-03-28).
 */
export function DeleteCardDialog({
  collectionId,
  card,
  collectionDisplayName,
  open,
  onOpenChange,
  onDeleted,
  onGone,
  onCloseAutoFocus,
}: DeleteCardDialogProps) {
  const t = useTranslations("collections");
  const authT = useTranslations("auth");
  const errorId = useId();
  const [pending, setPending] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPending(false);
      setErrorCode(null);
    }
  }, [open]);

  async function handleConfirm() {
    if (pending) return;

    setPending(true);
    setErrorCode(null);

    const outcome = await deleteCard(collectionId, card.id);

    if (outcome.ok) {
      setPending(false);
      onDeleted();
      onOpenChange(false);
      return;
    }

    setPending(false);
    setErrorCode(outcome.code);
  }

  function handleOpenChange(next: boolean) {
    if (pending) return;

    if (!next && errorCode !== null && GONE_CODES.has(errorCode)) {
      onGone();
    }

    onOpenChange(next);
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t("cards.deleteTitle", { word: card.word })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("cards.deleteBody", { collection: collectionDisplayName })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorCode ? (
          <p id={errorId} role="alert" className="break-words text-sm text-destructive">
            {t(cardErrorKey(errorCode))}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("cards.deleteKeep")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40"
            onClick={(event) => {
              // Stay open until the request settles; success closes explicitly.
              event.preventDefault();
              void handleConfirm();
            }}
          >
            {pending ? authT("pending") : t("cards.deleteConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
