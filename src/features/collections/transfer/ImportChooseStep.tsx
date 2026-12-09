"use client";

import { useEffect, useId } from "react";
import type { Dispatch, RefObject } from "react";
import { useTranslations } from "next-intl";
import { COLLECTION_NAME_MAX } from "@/features/collections/CollectionNameDialog";
import { ImportFilePicker } from "./ImportFilePicker";
import { CollectionSelectField, NewNameField } from "./ImportTargetFields";
import type { ImportCollectionChoice } from "./ImportTargetFields";
import { ImportTemplateHelp } from "./ImportTemplateHelp";
import type { ImportFlowAction, ImportFlowState } from "./importFlow";
import { downloadTemplate } from "./transfer-api";

type ImportChooseStepProps = {
  state: ImportFlowState;
  collections: readonly ImportCollectionChoice[];
  dispatch: Dispatch<ImportFlowAction>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  nameInputRef: RefObject<HTMLInputElement | null>;
  /** Why Preview is blocked, in catalog copy, with the id Preview's aria-describedby points to. */
  blockedHint: { id: string; text: string } | null;
};

const RADIO_ROW = "flex min-h-11 items-center gap-2 text-sm md:min-h-8";
const RADIO_INPUT =
  "size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/80";

/**
 * Step 1 body: the file, the column help and the target. Everything typed or
 * chosen lives in the flow reducer, so Back from the preview finds it again.
 * Focus lands on the file button when the step appears (open, or Back).
 *
 * The target is a fieldset with a legend and two native radios (the UI kit has
 * no radio group): an existing collection (a Select, the default preselected)
 * or a new one (a name field with a counter). Only the active choice's control
 * is rendered; the other's value is kept by the flow and returns when the
 * learner switches back. Switching never moves focus, so arrow keys keep
 * moving between the radios.
 */
export function ImportChooseStep({
  state,
  collections,
  dispatch,
  fileInputRef,
  nameInputRef,
  blockedHint,
}: ImportChooseStepProps) {
  const t = useTranslations("collections");
  const radioName = useId();
  const pending = state.pending !== null;
  const { error } = state;

  useEffect(() => {
    fileInputRef.current?.focus();
  }, [fileInputRef]);

  return (
    <>
      <ImportFilePicker
        file={state.file}
        disabled={pending}
        errorMessage={error?.where === "file" ? t(error.messageKey) : null}
        inputRef={fileInputRef}
        onFile={(file) => dispatch({ type: "fileChosen", file })}
      />
      <ImportTemplateHelp download={downloadTemplate} />
      <fieldset className="flex min-w-0 flex-col gap-2" disabled={pending}>
        {/* mb-2 stays: a fieldset's rendered legend sits outside its flex content box, so gap-2 never applies
            between it and the first radio and this margin is the only space (8px, the same as the row gap). */}
        <legend className="mb-2 text-sm font-semibold">{t("transfer.import.targetLabel")}</legend>
        <label className={RADIO_ROW}>
          <input
            type="radio"
            name={radioName}
            className={RADIO_INPUT}
            checked={state.targetMode === "existing"}
            onChange={() => dispatch({ type: "targetModeChanged", mode: "existing" })}
          />
          {t("transfer.import.targetExisting")}
        </label>
        {state.targetMode === "existing" ? (
          <CollectionSelectField
            collectionId={state.collectionId}
            collections={collections}
            disabled={pending}
            onCollection={(collectionId) => dispatch({ type: "collectionChanged", collectionId })}
          />
        ) : null}
        <label className={RADIO_ROW}>
          <input
            type="radio"
            name={radioName}
            className={RADIO_INPUT}
            checked={state.targetMode === "new"}
            onChange={() => dispatch({ type: "targetModeChanged", mode: "new" })}
          />
          {t("transfer.import.targetNew")}
        </label>
        {state.targetMode === "new" ? (
          <NewNameField
            value={state.newName}
            max={COLLECTION_NAME_MAX}
            errorMessage={error?.where === "name" ? t(error.messageKey) : null}
            inputRef={nameInputRef}
            disabled={pending}
            onChange={(name) => dispatch({ type: "nameChanged", name })}
          />
        ) : null}
      </fieldset>
      {blockedHint ? (
        <p id={blockedHint.id} className="text-sm text-muted-foreground">
          {blockedHint.text}
        </p>
      ) : null}
      {error?.where === "form" ? (
        <p role="alert" className="break-words text-sm text-destructive">
          {t(error.messageKey)}
        </p>
      ) : null}
    </>
  );
}
