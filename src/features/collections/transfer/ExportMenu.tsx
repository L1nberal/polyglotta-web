"use client";

import { useId, useState } from "react";
import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStatus } from "@/features/collections/StatusContext";
import { downloadExport } from "./transfer-api";
import type { ExportFormat } from "./transfer-api";
import { exportErrorKey } from "./transfer-errors";

/** Menu order: the formats a learner reaches for first come first. */
export const MENU_FORMATS: readonly ExportFormat[] = ["csv", "xlsx", "pdf", "apkg"];

type ExportMenuProps = {
  collectionId: string;
  /** Localized collection name used in the trigger's accessible name. */
  displayName: string;
  cardCount: number;
};

/**
 * Export button on the collection detail page (D-15): a menu of the four file
 * formats. The browser saves the server's file under the server's name (D-03);
 * success is announced in the status line, a failure shows catalog copy for its
 * code under the trigger (D-17). An empty collection has nothing to export: the
 * trigger is aria-disabled, not disabled, so a keyboard or screen-reader user can
 * still reach it and hear the hint it points to (D-15, UI-2), and it never opens
 * the menu. While a file is prepared the visible pending text is the trigger's
 * accessible name (UI-1).
 */
export function ExportMenu({ collectionId, displayName, cardCount }: ExportMenuProps) {
  const t = useTranslations("collections");
  const { announce, clear } = useStatus();
  const [pending, setPending] = useState<ExportFormat | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const hintId = useId();
  const empty = cardCount === 0;

  // The menu is controlled so an empty collection can refuse to open it from both
  // the pointer and the keyboard while the trigger stays focusable (UI-2).
  function handleOpenChange(next: boolean) {
    setOpen(next && !empty);
  }

  async function handleSelect(format: ExportFormat) {
    clear();
    setErrorKey(null);
    setPending(format);

    const outcome = await downloadExport(collectionId, format);

    setPending(null);

    if (outcome.ok) {
      announce(t("transfer.export.done", { format: format.toUpperCase() }));
    } else {
      setErrorKey(exportErrorKey(outcome.code));
    }
  }

  return (
    <>
      <DropdownMenu open={open} onOpenChange={handleOpenChange}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="max-md:h-11 max-sm:w-full md:h-8 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            aria-disabled={empty || undefined}
            // While pending the visible text ("Preparing your file...") is the name: a
            // static label would hide it from a screen reader (UI-1).
            aria-label={pending ? undefined : t("transfer.export.buttonLabel", { name: displayName })}
            aria-describedby={empty ? hintId : undefined}
            aria-busy={pending !== null}
          >
            <Download aria-hidden="true" />
            {pending ? t("transfer.export.pending") : t("transfer.export.button")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" aria-label={t("transfer.export.menuLabel")}>
          {MENU_FORMATS.map((format) => (
            <DropdownMenuItem
              key={format}
              disabled={pending !== null}
              onSelect={() => void handleSelect(format)}
            >
              {t(`transfer.export.formats.${format}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {empty ? (
        <p id={hintId} className="order-last basis-full max-w-72 text-sm text-muted-foreground max-sm:max-w-none">
          {t("transfer.export.emptyHint")}
        </p>
      ) : null}
      {errorKey ? (
        <p role="alert" className="order-last basis-full max-w-72 text-sm text-destructive max-sm:max-w-none">
          {t(errorKey)}
        </p>
      ) : null}
    </>
  );
}
