"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useDueCounts } from "@/features/study/DueCounts";
import { createCollection } from "./collections-api";
import { CollectionNameDialog } from "./CollectionNameDialog";
import type { NameSubmitOutcome } from "./CollectionNameDialog";
import { useStatus } from "./StatusContext";

/**
 * The one filled action of the Collections grid (COLL-01). A valid name
 * creates the collection, closes the dialog and re-renders the Server
 * Component so the grid props stay the source of truth; Radix returns focus to
 * this button on close.
 */
export function NewCollectionButton() {
  const t = useTranslations("collections");
  const router = useRouter();
  const { clear } = useStatus();
  const { refresh: refreshDueCounts } = useDueCounts();
  const [open, setOpen] = useState(false);

  async function handleSubmit(name: string): Promise<NameSubmitOutcome> {
    clear();

    const outcome = await createCollection(name);

    if (!outcome.ok) {
      return outcome;
    }

    router.refresh();
    refreshDueCounts();

    return { ok: true };
  }

  return (
    <>
      <Button
        type="button"
        size="lg"
        className="max-md:h-11 max-sm:w-full"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" />
        {t("new")}
      </Button>
      <CollectionNameDialog
        open={open}
        onOpenChange={setOpen}
        mode="create"
        initialName=""
        onSubmit={handleSubmit}
      />
    </>
  );
}
