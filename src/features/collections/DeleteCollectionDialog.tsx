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
import { collectionErrorKey } from "./collection-errors";
import { deleteCollection } from "./collections-api";

type DeleteCollectionDialogProps = {
  /** `cardCount` is the count shown on the tile when the dialog was opened. */
  collection: { id: string; cardCount: number };
  displayName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after the server confirmed the deletion; the dialog closes itself. */
  onDeleted: () => void;
  /**
   * The collection was already deleted elsewhere (COLLECTION_NOT_FOUND). Called
   * when the learner dismisses the dialog, not before: refreshing while it is
   * open would unmount the tile hosting it and swallow the message.
   */
  onGone: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/**
 * Permanent-deletion confirmation (D-03). The title names the collection and
 * the body states its exact card count as shown on the tile. The dismiss
 * button has initial focus (Radix AlertDialog) and is first in DOM order; the
 * destructive confirm is filled bg-destructive with white text (4.77:1).
 */
export function DeleteCollectionDialog({
  collection,
  displayName,
  open,
  onOpenChange,
  onDeleted,
  onGone,
  onCloseAutoFocus,
}: DeleteCollectionDialogProps) {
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

    const outcome = await deleteCollection(collection.id);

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

    if (!next && errorCode === "COLLECTION_NOT_FOUND") {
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
          <AlertDialogTitle>{t("deleteCollection.title", { name: displayName })}</AlertDialogTitle>
          <AlertDialogDescription>{t("deleteCollection.body", { count: collection.cardCount })}</AlertDialogDescription>
        </AlertDialogHeader>
        {errorCode ? (
          <p id={errorId} role="alert" className="break-words text-sm text-destructive">
            {t(collectionErrorKey(errorCode))}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("deleteCollection.keep")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40"
            onClick={(event) => {
              // Stay open until the request settles; success closes explicitly.
              event.preventDefault();
              void handleConfirm();
            }}
          >
            {pending ? authT("pending") : t("deleteCollection.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
