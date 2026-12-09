"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useStatus } from "@/features/collections/StatusContext";
import { useDueCounts } from "./DueCounts";
import { StudySettingsDialog } from "./StudySettingsDialog";

type StudySettingsButtonProps = {
  collectionId: string;
  /** Localized collection name shown in the dialog description. */
  displayName: string;
};

/**
 * Ghost trigger of the Study settings dialog on the collection detail page
 * (D-15). A successful save closes the dialog, refreshes the page, announces
 * it, refetches the due line and returns focus to this button.
 */
export function StudySettingsButton({ collectionId, displayName }: StudySettingsButtonProps) {
  const t = useTranslations("study");
  const router = useRouter();
  const { announce, clear } = useStatus();
  const { refresh } = useDueCounts();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function handleSaved() {
    setOpen(false);
    router.refresh();
    announce(t("settings.saved"));
    refresh();
  }

  function handleCloseAutoFocus(event: Event) {
    // Explicit hand-back so focus returns to the trigger after every way of closing.
    event.preventDefault();
    triggerRef.current?.focus();
  }

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        className="max-md:h-11 md:h-8"
        onClick={() => {
          clear();
          setOpen(true);
        }}
      >
        <Settings2 aria-hidden="true" />
        {t("settingsButton")}
      </Button>
      <StudySettingsDialog
        open={open}
        onOpenChange={setOpen}
        collectionId={collectionId}
        displayName={displayName}
        onSaved={handleSaved}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
    </>
  );
}
