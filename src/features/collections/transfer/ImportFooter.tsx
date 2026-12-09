"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import type { ImportFlowState } from "./importFlow";

type ImportFooterProps = {
  state: ImportFlowState;
  /** Preview is not available yet (no file, or a new collection without a name). */
  previewBlocked: boolean;
  /** The id of the paragraph that says why Preview is blocked; null when none is shown. */
  previewHintId: string | null;
  onBack: () => void;
  onClose: () => void;
};

/**
 * The pinned footer per step. Exactly one filled button: Preview, Add {count}
 * cards, or Close. While a request is pending every other way out is disabled.
 */
export function ImportFooter({
  state,
  previewBlocked,
  previewHintId,
  onBack,
  onClose,
}: ImportFooterProps) {
  const t = useTranslations("collections");
  const pending = state.pending !== null;
  const className = "border-t px-6 py-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]";

  if (state.step === "done") {
    return (
      <DialogFooter key="done" className={className}>
        <Button type="button" size="lg" onClick={onClose}>
          {t("transfer.import.close")}
        </Button>
      </DialogFooter>
    );
  }

  if (state.step === "preview") {
    const toAdd = state.report?.summary.toAdd ?? 0;

    return (
      <DialogFooter key="preview" className={className}>
        <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
          {t("transfer.import.back")}
        </Button>
        <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button type="submit" size="lg" disabled={pending || toAdd === 0}>
          {state.pending === "confirm"
            ? t("transfer.import.confirming")
            : t("transfer.import.confirm", { count: toAdd })}
        </Button>
      </DialogFooter>
    );
  }

  return (
    <DialogFooter key="choose" className={className}>
      <Button type="button" variant="outline" size="lg" disabled={pending} onClick={onClose}>
        {t("cancel")}
      </Button>
      <Button
        type="submit"
        size="lg"
        disabled={pending || previewBlocked}
        aria-describedby={previewHintId ?? undefined}
      >
        {state.pending === "preview" ? t("transfer.import.previewing") : t("transfer.import.preview")}
      </Button>
    </DialogFooter>
  );
}
