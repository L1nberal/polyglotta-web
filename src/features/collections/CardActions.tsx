"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { SupportedLanguage } from "@/features/analysis/types";
import { useDueCounts } from "@/features/study/DueCounts";
import { CardFormDialog } from "./CardFormDialog";
import { DeleteCardDialog } from "./DeleteCardDialog";
import { focusAfterRemoval, neighbourFocusTarget } from "./focus-after-removal";
import { useStatus } from "./StatusContext";
import type { Card } from "./types";

export type CardActionsProps = {
  card: Card;
  collectionId: string;
  /** Localized name of the collection: the stored name, or collections.defaultName while it is null. */
  collectionDisplayName: string;
  locale: string;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** The server's word-level switch; false hides the form's Level field (G-05-12). */
  wordLevels?: boolean;
};

/**
 * The Edit and Delete controls of one card row (COLL-05, D-08, D-11), rendered
 * inside the CardItem actions row (which supplies the right-aligned flex
 * layout). Edit opens the shared card form pre-filled; a save refreshes the
 * server-rendered list (order does not change on edit), announces the change
 * and hands focus back to this row's Edit button. Delete asks for a
 * confirmation naming the word and the collection; after it the learner keeps
 * their place: focus moves to the card that took the deleted card's index.
 */
export function CardActions({
  card,
  collectionId,
  collectionDisplayName,
  locale,
  targetLanguage,
  nativeLanguage,
  wordLevels = true,
}: CardActionsProps) {
  const t = useTranslations("collections");
  const router = useRouter();
  const { announce, clear } = useStatus();
  const { refresh: refreshDueCounts } = useDueCounts();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const deleted = useRef(false);
  const gone = useRef(false);
  const cancelFocus = useRef<(() => void) | null>(null);

  function handleSaved(saved: Card) {
    router.refresh();
    announce(t("cards.updated", { word: saved.word }));
    // An edit does not change the schedule, but keeps the due line truthful (WR-07).
    refreshDueCounts();
  }

  function handleDeleted() {
    deleted.current = true;

    // Read the neighbour while the row still exists, then watch for the refreshed
    // list to drop it: this row unmounts in that very commit.
    const rowId = `card-${card.id}`;
    cancelFocus.current?.();
    cancelFocus.current = focusAfterRemoval(rowId, neighbourFocusTarget(rowId));
    announce(t("cards.deleted", { word: card.word }));
    router.refresh();
    refreshDueCounts();
  }

  // Deleted elsewhere: the list is refreshed only once the dialog is dismissed,
  // because the refresh removes this very row (and the dialog hosted in it).
  function handleGone() {
    gone.current = true;
    router.refresh();
  }

  function handleDeleteCloseAutoFocus(event: Event) {
    // Success: focusAfterRemoval owns focus. Gone: the row and its buttons are
    // leaving, so the page h1 takes it. Keep card / failure: back to Delete.
    event.preventDefault();

    if (deleted.current) return;

    if (gone.current) {
      document.getElementById("page-title")?.focus();
      return;
    }

    deleteRef.current?.focus();
  }

  return (
    <>
      <Button
        ref={editRef}
        type="button"
        variant="ghost"
        aria-label={t("cards.editLabel", { word: card.word })}
        className="max-md:min-h-11 md:h-8"
        onClick={() => {
          clear();
          cancelFocus.current?.();
          setEditOpen(true);
        }}
      >
        <Pencil aria-hidden="true" />
        {t("cards.edit")}
      </Button>
      <CardFormDialog
        mode="edit"
        card={card}
        open={editOpen}
        onOpenChange={setEditOpen}
        collectionId={collectionId}
        locale={locale}
        targetLanguage={targetLanguage}
        nativeLanguage={nativeLanguage}
        wordLevels={wordLevels}
        returnFocusRef={editRef}
        onSaved={handleSaved}
        onGone={() => router.refresh()}
      />
      <Button
        ref={deleteRef}
        type="button"
        variant="ghost"
        aria-label={t("cards.deleteLabel", { word: card.word })}
        className="max-md:min-h-11 md:h-8"
        onClick={() => {
          clear();
          cancelFocus.current?.();
          deleted.current = false;
          gone.current = false;
          setDeleteOpen(true);
        }}
      >
        <Trash2 aria-hidden="true" />
        {t("delete")}
      </Button>
      <DeleteCardDialog
        collectionId={collectionId}
        card={{ id: card.id, word: card.word }}
        collectionDisplayName={collectionDisplayName}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={handleDeleted}
        onGone={handleGone}
        onCloseAutoFocus={handleDeleteCloseAutoFocus}
      />
    </>
  );
}
