"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { SupportedLanguage } from "@/features/analysis/types";
import { useStatus } from "@/features/collections/StatusContext";
import { useDueCounts } from "@/features/study/DueCounts";
import { ImportDialog } from "./ImportDialog";
import type { ImportFinished } from "./ImportDialog";
import type { ImportCollectionChoice } from "./ImportTargetFields";

type ImportButtonProps = {
  /** The learner's collections in page order, default first, names already localized. */
  collections: readonly ImportCollectionChoice[];
  /** Language of the words in the file, used for the `lang` attribute of row words. */
  targetLanguage: SupportedLanguage;
};

/**
 * Import entry on the collections list page (D-16): an outline button beside
 * the filled New collection. Closing the dialog after an import refreshes the
 * Server Component data and the due counts and announces the result in the
 * page status line; closing at any earlier step changes nothing. Focus returns
 * to this button on close.
 */
export function ImportButton({ collections, targetLanguage }: ImportButtonProps) {
  const t = useTranslations("collections");
  const router = useRouter();
  const { announce, clear } = useStatus();
  const { refresh: refreshDueCounts } = useDueCounts();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function handleFinished({ added, name }: ImportFinished) {
    router.refresh();
    refreshDueCounts();
    announce(t("transfer.import.done", { count: added, name }));
  }

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size="lg"
        className="max-md:h-11 max-sm:w-full"
        onClick={() => {
          clear();
          setOpen(true);
        }}
      >
        <Upload aria-hidden="true" />
        {t("transfer.import.button")}
      </Button>
      <ImportDialog
        open={open}
        onOpenChange={setOpen}
        collections={collections}
        targetLanguage={targetLanguage}
        returnFocusRef={buttonRef}
        onFinished={handleFinished}
      />
    </>
  );
}
