"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { SupportedLanguage } from "@/features/analysis/types";
import { useDueCounts } from "@/features/study/DueCounts";
import { CardFormDialog } from "./CardFormDialog";
import { useStatus } from "./StatusContext";
import type { Card } from "./types";

type AddCardButtonProps = {
  collectionId: string;
  locale: string;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** The server's word-level switch; false hides the form's Level field (G-05-12). */
  wordLevels?: boolean;
};

/**
 * The one filled "Add word" button of the collection page (COLL-04, D-09). It
 * opens the shared card form; a saved card refreshes the server-rendered list
 * (the new card is first) and is announced in the status line. The dialog
 * hands focus back to this button when it closes (UI-SPEC "Focus").
 */
export function AddCardButton({
  collectionId,
  locale,
  targetLanguage,
  nativeLanguage,
  wordLevels = true,
}: AddCardButtonProps) {
  const t = useTranslations("collections");
  const router = useRouter();
  const { announce, clear } = useStatus();
  const { refresh: refreshDueCounts } = useDueCounts();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function handleSaved(card: Card) {
    router.refresh();
    announce(t("cards.added", { word: card.word }));
    // A New card changes the due line (WR-07).
    refreshDueCounts();
  }

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        className="max-sm:h-11 max-sm:w-full"
        onClick={() => {
          clear();
          setOpen(true);
        }}
      >
        <Plus aria-hidden="true" />
        {t("cards.add")}
      </Button>
      <CardFormDialog
        mode="add"
        open={open}
        onOpenChange={setOpen}
        collectionId={collectionId}
        locale={locale}
        targetLanguage={targetLanguage}
        nativeLanguage={nativeLanguage}
        wordLevels={wordLevels}
        returnFocusRef={buttonRef}
        onSaved={handleSaved}
      />
    </>
  );
}
