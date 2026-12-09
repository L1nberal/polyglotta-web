"use client";

import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { countWords } from "./entryKinds";
import { PassagePanel } from "./PassagePanel";
import type { AnalysisResult } from "./types";
import { WordListPanel } from "./WordListPanel";

type ResultViewProps = {
  result: AnalysisResult;
  selected: ReadonlySet<number>;
  savedIds?: ReadonlySet<number>;
  /** Entry ids already in the chosen collection before this visit's saves. */
  alreadyIds?: ReadonlySet<number>;
  /** The chosen collection's display name, for the strip hints. */
  collectionName?: string | null;
  /** True while a save is in flight. */
  saving?: boolean;
  onToggle: (entryId: number) => void;
};

const NO_IDS: ReadonlySet<number> = new Set();

/** Below lg the inactive panel is hidden; from lg both are always visible. */
const PANEL_CLASSES = "max-lg:data-[state=inactive]:hidden";

/**
 * The two result panels. From lg they sit side by side; below lg they become
 * Text / Words tabs. Both panels stay mounted (forceMount) so the selection and
 * roving focus survive a tab switch. Radix only sets `hidden` on unmounted
 * content, so forceMount never hides a panel and the lg layout needs no override.
 */
export function ResultView({
  result,
  selected,
  savedIds = NO_IDS,
  alreadyIds = NO_IDS,
  collectionName = null,
  saving = false,
  onToggle,
}: ResultViewProps) {
  const t = useTranslations("analysis");
  const wordCount = countWords(result.entries);

  return (
    <Tabs defaultValue="text" className="gap-4">
      <div className="lg:hidden">
        <TabsList className="h-10 w-full group-data-horizontal/tabs:h-10">
          <TabsTrigger value="text" className="whitespace-nowrap px-1.5">
            {t("tabText")}
          </TabsTrigger>
          <TabsTrigger value="words" className="whitespace-nowrap px-1.5">
            {t("tabWords", { count: wordCount })}
          </TabsTrigger>
        </TabsList>
      </div>
      <div className="lg:grid lg:grid-cols-2 lg:gap-6">
        <TabsContent value="text" forceMount className={PANEL_CLASSES}>
          <PassagePanel
            result={result}
            selected={selected}
            savedIds={savedIds}
            alreadyIds={alreadyIds}
            collectionName={collectionName}
            disabled={saving}
            onToggle={onToggle}
          />
        </TabsContent>
        <TabsContent value="words" forceMount className={PANEL_CLASSES}>
          <WordListPanel
            entries={result.entries}
            selected={selected}
            savedIds={savedIds}
            alreadyIds={alreadyIds}
            disabled={saving}
            onToggle={onToggle}
          />
        </TabsContent>
      </div>
    </Tabs>
  );
}
