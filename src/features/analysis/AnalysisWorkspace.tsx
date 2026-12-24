"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WordBubble } from "@/features/illustration/WordBubble";
import { createCollection } from "@/features/collections/collections-api";
import {
  CollectionNameDialog,
  type NameSubmitOutcome,
} from "@/features/collections/CollectionNameDialog";
import { useCollectionChoice } from "./CollectionChoiceContext";
import { countWords } from "./entryKinds";
import { PassageInput } from "./PassageInput";
import { ResultView } from "./ResultView";
import { SelectionBar } from "./SelectionBar";
import { entryIdMap } from "./remapSelection";
import { initialSelection, selectionReducer } from "./selectionReducer";
import type { AnalysisResult, SupportedLanguage } from "./types";
import { useAnalysis } from "./useAnalysis";
import { usePresentIds } from "./usePresentIds";
import { useSaveWords } from "./useSaveWords";
import { useYouTubeVideo } from "./youtube/useYouTubeVideo";
import { VideoHeader } from "./youtube/VideoHeader";
import { YouTubePanel } from "./youtube/YouTubePanel";

type InputMode = "text" | "youtube";

const NO_IDS: ReadonlySet<number> = new Set();

/** Decorative coral-to-sun-to-violet strip flush with the top of an input card (D-24). */
function InputTopBar() {
  return (
    <div
      aria-hidden="true"
      className="-mt-(--card-spacing) h-2 shrink-0 bg-linear-to-r from-coral via-sun to-violet"
    />
  );
}

type AnalysisWorkspaceProps = {
  targetLanguage: SupportedLanguage;
  targetName: string;
};

/**
 * Composes the analysis screen from the scan hook and the input and passage
 * components. It owns no fetch logic and no copy of its own beyond headings.
 */
export function AnalysisWorkspace({ targetLanguage, targetName }: AnalysisWorkspaceProps) {
  const t = useTranslations("analysis");
  const analysis = useAnalysis(targetLanguage);
  // Called here, not in the panel: the result view replaces the idle view, and the
  // loaded parts must survive it so "Choose another part" needs no second request.
  const video = useYouTubeVideo({ analyzeWith: analysis.analyzeWith });
  const [mode, setMode] = useState<InputMode>("text");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const showingResult = analysis.status === "result" && analysis.result !== null;
  // One selection above both panels so passage, list and bar share it.
  const [selected, dispatch] = useReducer(selectionReducer, initialSelection);
  const choice = useCollectionChoice();
  const [creatingCollection, setCreatingCollection] = useState(false);
  // The Save-to trigger that opened the name dialog; it gets focus back when the dialog closes.
  const newCollectionReturn = useRef<HTMLElement | null>(null);
  const {
    pending,
    savedByCollection,
    lastOutcome,
    errorCode: saveErrorCode,
    save,
    dismiss,
    remap: remapSaved,
    reset: resetSave,
  } = useSaveWords();
  // Selection changes dismiss the last save message; a save in flight freezes the selection.
  const onToggle = useCallback(
    (entryId: number) => {
      if (pending) return;
      dismiss();
      dispatch({ type: "toggle", entryId });
    },
    [pending, dismiss],
  );
  const onClear = useCallback(() => {
    if (pending) return;
    dismiss();
    dispatch({ type: "clear" });
  }, [pending, dismiss]);
  const { result: currentResult, scanNew } = analysis;

  // A new result (or leaving the result) always starts from an empty selection.
  const currentAnalysisId = currentResult?.analysisId ?? null;
  useEffect(() => {
    dispatch({ type: "reset" });
    resetSave();
  }, [currentAnalysisId, resetSave]);

  // A continued scan of the same passage keeps its analysisId but renumbers the
  // entries when it adds words: the selection and saved marks follow each entry
  // to its new id.
  const previousResult = useRef<AnalysisResult | null>(null);
  useEffect(() => {
    const previous = previousResult.current;

    previousResult.current = currentResult;
    if (!previous || !currentResult || previous === currentResult) return;
    if (previous.analysisId !== currentResult.analysisId) return;

    const map = entryIdMap(previous, currentResult);

    dispatch({ type: "remap", map });
    remapSaved(map);
  }, [currentResult, remapSaved]);

  // Counts returns to the picker so it can move keyboard focus to its heading.
  const [pickerFocus, setPickerFocus] = useState(0);

  const handleScanNew = useCallback(() => {
    dispatch({ type: "reset" });
    resetSave();
    scanNew();
    if (mode === "youtube") setPickerFocus((count) => count + 1);
  }, [scanNew, resetSave, mode]);

  // An error from one mode must never show in the other.
  const handleModeChange = useCallback(
    (next: string) => {
      if (next !== "text" && next !== "youtube") return;
      if (analysis.status === "error") scanNew();
      // A stale return signal must not pull focus when the picker remounts.
      setPickerFocus(0);
      setMode(next);
    },
    [analysis.status, scanNew],
  );

  // A new transcript request starts clean: a part failure from the previous parts
  // must not reappear under the new ones.
  const { load: loadVideo } = video;
  const handleLoadVideo = useCallback(() => {
    if (analysis.status === "error") scanNew();
    void loadVideo();
  }, [analysis.status, scanNew, loadVideo]);

  const selectedCollectionId = choice?.selectedId ?? null;

  // Per chosen collection (D-10): ids saved this visit, plus the server's already-present ids.
  const savedIds = savedByCollection.get(selectedCollectionId ?? "") ?? NO_IDS;
  // Re-asked when a continuation adds entries, so new words already in the collection are marked.
  const presentIds = usePresentIds(
    selectedCollectionId,
    currentResult?.analysisId ?? null,
    currentResult?.entries.length ?? 0,
  );
  const alreadyIds = useMemo(
    () => new Set([...presentIds].filter((id) => !savedIds.has(id))),
    [presentIds, savedIds],
  );
  // Everything already in the chosen collection: saving any of it creates an extra card.
  const knownIds = useMemo(() => new Set([...savedIds, ...alreadyIds]), [savedIds, alreadyIds]);

  const removeCollection = choice?.remove;
  const selectCollection = choice?.select;
  const addCollection = choice?.add;

  // Changing the collection dismisses the last outcome. Done here, not in an effect, so a
  // reselect after COLLECTION_NOT_FOUND cannot wipe the explanation.
  const handleSelectCollection = useCallback(
    (id: string) => {
      if (pending) return;
      dismiss();
      selectCollection?.(id);
    },
    [pending, dismiss, selectCollection],
  );

  /** Saves the selection into exactly `collectionId`; a vanished collection is dropped, never replaced. */
  const saveInto = useCallback(
    async (collectionId: string) => {
      if (!currentResult) return;

      // A collection created a moment ago has nothing in it, whatever the chosen one holds.
      const known = collectionId === selectedCollectionId ? knownIds : NO_IDS;
      const outcome = await save(
        collectionId,
        currentResult.analysisId,
        selected,
        known,
        currentResult.entries.length,
      );

      if (outcome.ok) {
        dispatch({ type: "clear" });
      } else if (outcome.code === "COLLECTION_NOT_FOUND") {
        removeCollection?.(collectionId);
      }
    },
    [currentResult, save, selected, selectedCollectionId, knownIds, removeCollection],
  );

  const handleSave = useCallback(async () => {
    if (selectedCollectionId) await saveInto(selectedCollectionId);
  }, [selectedCollectionId, saveInto]);

  // "+ New collection" (D-07): create, select, then save the picked words into it. The new id
  // comes from the create response, never from the (stale) previous choice.
  const handleCreateCollection = useCallback(
    async (name: string): Promise<NameSubmitOutcome> => {
      const created = await createCollection(name);

      if (!created.ok) return created;

      dismiss();
      addCollection?.(created.collection);
      if (selected.size > 0) await saveInto(created.collection.id);

      // The dialog closes whatever the save outcome; a save error shows in the bar.
      return { ok: true };
    },
    [dismiss, addCollection, selected, saveInto],
  );

  // Move focus to the result heading when the scan completes.
  useEffect(() => {
    if (showingResult) headingRef.current?.focus();
  }, [showingResult]);

  if (showingResult && analysis.result) {
    const { result } = analysis;
    const wordCount = countWords(result.entries);
    // The video part this result came from, named under the video header.
    const scannedPart =
      mode === "youtube" && video.lastPickedIndex !== null
        ? (video.transcript?.segments.find((segment) => segment.index === video.lastPickedIndex) ?? null)
        : null;

    return (
      <div className="flex min-h-full flex-col">
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 pb-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="font-heading text-2xl font-semibold tracking-normal outline-none"
            >
              {t("resultTitle")}
            </h1>
            <Button type="button" variant="outline" onClick={handleScanNew}>
              {mode === "youtube" ? t("youtube.chooseAnother") : t("scanNew")}
            </Button>
          </div>
          <p role="status" className="sr-only">
            {t("statusDone", { count: wordCount })}
          </p>
          {analysis.incomplete || analysis.continuing ? (
            <div
              data-continue-status=""
              className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm"
            >
              <p role="status" className="flex items-center gap-2">
                {analysis.continuing ? (
                  <Loader2 aria-hidden className="size-4 animate-spin text-primary" />
                ) : null}
                {analysis.continuing ? t("continuing") : t("incomplete")}
              </p>
              {analysis.continuing ? null : (
                <Button type="button" size="sm" variant="outline" onClick={analysis.continueScan}>
                  {t("continueScan")}
                </Button>
              )}
            </div>
          ) : null}
          {mode === "youtube" && video.transcript ? (
            <div className="mt-6">
              <VideoHeader
                videoId={video.transcript.videoId}
                title={video.transcript.title}
                channel={video.transcript.channel}
                autoGenerated={video.transcript.autoGenerated}
              />
              {scannedPart ? (
                <p data-scanned-part className="mt-3 text-sm font-medium text-primary">
                  {t("youtube.scannedPart", { number: scannedPart.index + 1 })}
                </p>
              ) : null}
            </div>
          ) : null}
          <div data-motion="result" className="mt-8">
            <ResultView
              result={result}
              selected={selected}
              savedIds={savedIds}
              alreadyIds={alreadyIds}
              collectionName={choice?.selected ? choice.nameOf(choice.selected) : null}
              saving={pending}
              onToggle={onToggle}
            />
          </div>
        </main>
        <SelectionBar
          count={selected.size}
          pending={pending}
          choice={choice}
          outcome={lastOutcome}
          errorCode={saveErrorCode}
          onSelectCollection={handleSelectCollection}
          onNewCollection={() => {
            // CollectionSelect has just focused its trigger.
            const active = document.activeElement;
            newCollectionReturn.current = active instanceof HTMLElement ? active : null;
            setCreatingCollection(true);
          }}
          onClear={onClear}
          onSave={handleSave}
        />
        {choice ? (
          <CollectionNameDialog
            open={creatingCollection}
            onOpenChange={setCreatingCollection}
            mode="create"
            initialName=""
            description={
              selected.size > 0 ? t("createAndSaveHint", { count: selected.size }) : undefined
            }
            submitLabel={selected.size > 0 ? t("createAndSave") : undefined}
            onSubmit={handleCreateCollection}
            onCloseAutoFocus={(event) => {
              const target = newCollectionReturn.current;

              newCollectionReturn.current = null;
              if (!target?.isConnected) return;

              event.preventDefault();
              target.focus();
            }}
          />
        ) : null}
      </div>
    );
  }

  // Switching modes mid-request would orphan its result, so the tabs wait for it.
  const modeLocked = video.phase === "loading" || analysis.status === "scanning";
  const partErrorCode = analysis.status === "error" ? analysis.errorCode : null;

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <div className="flex items-center justify-between gap-6">
        <h1
          tabIndex={-1}
          className="font-heading text-2xl font-semibold tracking-normal outline-none"
        >
          {t("title")}
        </h1>
        <div
          aria-hidden="true"
          data-motion="analyze-art"
          className="pointer-events-none relative hidden h-16 w-44 shrink-0 sm:block"
        >
          <WordBubble tint="coral" className="absolute left-0 top-0 h-7 px-3" />
          <WordBubble tint="violet" className="absolute left-20 top-3 h-7 px-3" />
          <WordBubble tint="sun" className="absolute left-4 top-9 h-7 px-3" />
        </div>
      </div>
      <Tabs value={mode} onValueChange={handleModeChange} data-tour="input" className="mt-8">
        <TabsList aria-label={t("youtube.modeLabel")}>
          <TabsTrigger value="text" disabled={modeLocked}>
            {t("youtube.modeText")}
          </TabsTrigger>
          <TabsTrigger value="youtube" disabled={modeLocked}>
            {t("youtube.modeVideo")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="text">
          <Card>
            <InputTopBar />
            <CardContent>
              <PassageInput
                value={analysis.text}
                onChange={analysis.setText}
                onScan={analysis.scan}
                scanning={analysis.status === "scanning"}
                slow={analysis.slow}
                targetLanguage={targetLanguage}
                targetName={targetName}
                errorCode={analysis.errorCode}
                detected={analysis.detected}
                failureCount={analysis.failureCount}
              />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="youtube">
          <Card>
            <InputTopBar />
            <CardContent>
              <YouTubePanel
                url={video.url}
                onUrlChange={video.setUrl}
                onLoad={handleLoadVideo}
                onRetry={handleLoadVideo}
                phase={video.phase}
                progress={video.progress}
                transcript={video.transcript}
                targetName={targetName}
                targetLanguage={targetLanguage}
                loadErrorCode={video.phase === "error" ? video.errorCode : null}
                partErrorCode={partErrorCode}
                partDetected={analysis.detected}
                notice={video.notice}
                failureCount={video.failureCount}
                partFailureCount={video.partFailureCount}
                lastPickedIndex={video.lastPickedIndex}
                pickedIndex={video.pickedIndex}
                scannedIndexes={video.scannedIndexes}
                analyzing={analysis.status === "scanning"}
                slow={analysis.slow}
                focusSignal={pickerFocus}
                onPick={video.pick}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </main>
  );
}
