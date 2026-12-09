"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useDueCounts } from "@/features/study/DueCounts";
import { renameCollection } from "./collections-api";
import { CollectionNameDialog } from "./CollectionNameDialog";
import type { NameSubmitOutcome } from "./CollectionNameDialog";
import { DeleteCollectionDialog } from "./DeleteCollectionDialog";
import { FOCUS_TITLE_KEY, useStatus } from "./StatusContext";

export type CollectionActionsProps = {
  collection: { id: string; name: string | null; isDefault: boolean; cardCount: number };
  /** Localized name: the stored name, or collections.defaultName while it is null. */
  displayName: string;
  locale: string;
  /**
   * What happens after a confirmed deletion: "refresh" (grid) re-renders the
   * list, announces it and focuses the h1; "leave" (detail page) navigates to
   * the grid, whose h1 takes focus through a one-shot flag.
   */
  afterDelete?: "refresh" | "leave";
  /** Extra classes for the row, e.g. `justify-start` in the detail header. */
  className?: string;
  /**
   * Tile row: tighter gap and ghost-button padding so Study, Rename and Delete
   * fit one row at the lg 3-column width (about 282px of content). Defaults to
   * false, which keeps the detail header's classes unchanged.
   */
  compact?: boolean;
};

/**
 * The Rename / Delete controls of one collection (tile and detail header).
 * Each action runs through a dialog; this row never shows a spinner or an
 * error itself. The default collection can be renamed but never deleted: its
 * Delete control is not rendered at all (D-02).
 */
export function CollectionActions({
  collection,
  displayName,
  locale,
  afterDelete = "refresh",
  className,
  compact = false,
}: CollectionActionsProps) {
  const t = useTranslations("collections");
  const router = useRouter();
  const { announce, clear } = useStatus();
  const { refresh: refreshDueCounts } = useDueCounts();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The count stated in the confirmation is the one shown when it was opened.
  const [deleteCount, setDeleteCount] = useState(collection.cardCount);
  const deleted = useRef(false);

  async function handleRename(name: string): Promise<NameSubmitOutcome> {
    clear();

    const outcome = await renameCollection(collection.id, name);

    if (!outcome.ok) {
      return outcome;
    }

    router.refresh();

    return { ok: true };
  }

  function leaveToGrid() {
    try {
      window.sessionStorage.setItem(FOCUS_TITLE_KEY, "1");
    } catch {
      // Focus hand-off is best effort when storage is unavailable.
    }
    router.push(`/${locale}/collections`);
  }

  function handleDeleted() {
    deleted.current = true;

    if (afterDelete === "leave") {
      leaveToGrid();
      return;
    }

    router.refresh();
    // The "leave" branch navigates to the grid, whose own provider fetches on mount.
    refreshDueCounts();
    announce(t("deleteCollection.done", { name: displayName }));
  }

  // Deleted elsewhere: the list is refreshed only once the dialog is dismissed,
  // because the refresh removes this very row (and the dialog hosted in it).
  function handleGone() {
    deleted.current = true;

    if (afterDelete === "leave") {
      leaveToGrid();
      return;
    }

    router.refresh();
  }

  function handleCloseAutoFocus(event: Event) {
    // The trigger no longer exists after a deletion: hand focus to the page h1.
    if (deleted.current && afterDelete === "refresh") {
      event.preventDefault();
      document.getElementById("page-title")?.focus();
    }
  }

  const buttonClass = cn("max-md:min-h-11 md:h-8", compact && "px-2 gap-1.5");

  return (
    <div className={cn("flex min-w-0 flex-wrap justify-end", compact ? "gap-1" : "gap-2", className)}>
      <Button
        type="button"
        variant="ghost"
        aria-label={t("renameLabel", { name: displayName })}
        className={buttonClass}
        onClick={() => setRenameOpen(true)}
      >
        <Pencil aria-hidden="true" />
        {t("rename")}
      </Button>
      {collection.isDefault ? null : (
        <Button
          type="button"
          variant="ghost"
          aria-label={t("deleteLabel", { name: displayName })}
          className={buttonClass}
          onClick={() => {
            clear();
            setDeleteCount(collection.cardCount);
            setDeleteOpen(true);
          }}
        >
          <Trash2 aria-hidden="true" />
          {t("delete")}
        </Button>
      )}
      <CollectionNameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        mode="rename"
        initialName={displayName}
        onSubmit={handleRename}
      />
      {collection.isDefault ? null : (
        <DeleteCollectionDialog
          collection={{ id: collection.id, cardCount: deleteCount }}
          displayName={displayName}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onDeleted={handleDeleted}
          onGone={handleGone}
          onCloseAutoFocus={handleCloseAutoFocus}
        />
      )}
    </div>
  );
}
