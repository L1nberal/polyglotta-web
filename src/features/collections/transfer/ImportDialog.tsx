"use client";

import { useEffect, useId, useReducer, useRef, useState } from "react";
import type { FormEvent, RefObject } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SupportedLanguage } from "@/features/analysis/types";
import { ImportChooseStep } from "./ImportChooseStep";
import { ImportDoneStep } from "./ImportDoneStep";
import { ImportFooter } from "./ImportFooter";
import { ImportPreviewStep } from "./ImportPreviewStep";
import type { ImportCollectionChoice } from "./ImportTargetFields";
import {
  importFlowReducer,
  initialImportFlow,
  precheck,
  routeConfirmError,
  routePreviewError,
  targetOf,
} from "./importFlow";
import type { ImportErrorPlace, ImportFlowError } from "./importFlow";
import { confirmImport, previewImport } from "./transfer-api";

/** What the page needs to know when the learner closes the dialog after an import. */
export type ImportFinished = { added: number; name: string };

type ImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collections: readonly ImportCollectionChoice[];
  targetLanguage: SupportedLanguage;
  /**
   * The control that opened the dialog. The dialog has no Radix trigger (its
   * host controls it), and some browsers do not focus a button on click, so
   * this element takes focus when the dialog closes.
   */
  returnFocusRef: RefObject<HTMLElement | null>;
  /** Called when the dialog closes from the done step, before `onOpenChange(false)`. */
  onFinished: (finished: ImportFinished) => void;
};

/** The default collection leads the list; without one the first collection stands in. */
function defaultCollectionId(collections: readonly ImportCollectionChoice[]): string {
  return (collections.find((collection) => collection.isDefault) ?? collections[0])?.id ?? "";
}

/**
 * The import dialog (D-13, D-16): choose a file and a target, preview what the
 * server would do, confirm, see the result. The steps run in a fixed order and
 * only Confirm writes anything: closing at the choose or preview step sends
 * nothing more. While a request is pending every way out is blocked, and an
 * outside click never closes the dialog because it holds a chosen file.
 */
export function ImportDialog({
  open,
  onOpenChange,
  collections,
  targetLanguage,
  returnFocusRef,
  onFinished,
}: ImportDialogProps) {
  const t = useTranslations("collections");
  const [state, dispatch] = useReducer(
    importFlowReducer,
    collections,
    (initial) => initialImportFlow(defaultCollectionId(initial)),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /** The control inside the form that had focus when a request started, to give it back. */
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  /**
   * A request to move focus after a failure. A fresh object per failure, so two
   * identical failures in a row each fire; `handledRequestRef` makes the effect
   * carry each one out exactly once.
   */
  const [focusRequest, setFocusRequest] = useState<{ where: ImportErrorPlace } | null>(null);
  const handledRequestRef = useRef<object | null>(null);
  const hintId = useId();
  const [wasOpen, setWasOpen] = useState(open);

  // Every open starts from a reset flow (no file, existing target, default selected).
  // Adjusted during render so the previous result never shows for a frame.
  if (open !== wasOpen) {
    setWasOpen(open);

    if (open) dispatch({ type: "reset", collectionId: defaultCollectionId(collections) });
  }

  const pending = state.pending !== null;
  const targetName =
    state.targetMode === "existing"
      ? (collections.find((collection) => collection.id === state.collectionId)?.displayName ?? "")
      : state.newName.trim();
  const previewBlocked =
    state.file === null ||
    (state.targetMode === "existing" ? state.collectionId === "" : state.newName.trim().length === 0);

  // Why Preview is blocked, in the catalog's own sentences: no file first, then a new
  // collection without a name. Hidden while pending, and when the same sentence is
  // already on screen as a field error.
  const blockedKey =
    state.file === null
      ? "transfer.errors.fileRequired"
      : state.targetMode === "new" && state.newName.trim().length === 0
        ? "name.errors.required"
        : null;
  const hintKey =
    state.step === "choose" && !pending && blockedKey !== null && state.error?.messageKey !== blockedKey
      ? blockedKey
      : null;

  /**
   * Carries out a focus request once React has committed the state that cleared
   * `pending`. Focusing earlier (the old microtask) hit a control that was still
   * disabled and did nothing (WR-03). A file or name error goes to its field; a
   * form alert or a failed confirm gives focus back to the control that had it
   * (a browser drops it when the fieldset or button is disabled), or to the
   * enabled submit button. A form alert never pulls focus to the alert itself.
   */
  useEffect(() => {
    if (focusRequest === null || pending || handledRequestRef.current === focusRequest) return;

    handledRequestRef.current = focusRequest;

    const { where } = focusRequest;

    if (where === "file") {
      fileInputRef.current?.focus();
      return;
    }

    if (where === "name" && nameInputRef.current) {
      nameInputRef.current.focus();
      return;
    }

    const remembered = restoreFocusRef.current;

    restoreFocusRef.current = null;

    const target =
      remembered?.isConnected && !remembered.matches(":disabled")
        ? remembered
        : formRef.current?.querySelector<HTMLElement>('button[type="submit"]:not(:disabled)');

    target?.focus();
  }, [focusRequest, pending]);

  /** Fails the flow and asks for focus once the failure has rendered. */
  function fail(error: ImportFlowError) {
    dispatch({ type: "failed", error });
    setFocusRequest({ where: error.where });
  }

  /** Remembers the focused control of the form so a failure can give focus back to it. */
  function rememberFocus() {
    const active = document.activeElement;

    restoreFocusRef.current =
      active instanceof HTMLElement && formRef.current?.contains(active) ? active : null;
  }

  async function handlePreview() {
    // Convenience checks only (D-10): a refusal sends nothing, the server stays the authority.
    const refusal = precheck(state);

    if (refusal) {
      fail(refusal);
      return;
    }

    if (!state.file) return;

    rememberFocus();
    dispatch({ type: "previewStarted" });

    const outcome = await previewImport(state.file, targetOf(state));

    if (outcome.ok) {
      dispatch({ type: "previewSucceeded", report: outcome.report });
    } else {
      fail(routePreviewError(outcome.code, state.targetMode));
    }
  }

  async function handleConfirm() {
    if (!state.file) return;

    rememberFocus();
    dispatch({ type: "confirmStarted" });

    const outcome = await confirmImport(state.file, targetOf(state));

    if (outcome.ok) {
      dispatch({ type: "confirmSucceeded", result: outcome.result });
    } else {
      fail(routeConfirmError(outcome.code));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    if (state.step === "choose") void handlePreview();
    else if (state.step === "preview") void handleConfirm();
  }

  // Every way out funnels through here: pending blocks it, and a close from the done step is reported.
  function requestOpenChange(next: boolean) {
    if (pending) return;

    if (!next && state.step === "done" && state.result) {
      onFinished({ added: state.result.added, name: targetName });
    }

    onOpenChange(next);
  }

  const description =
    state.step === "choose"
      ? t("transfer.import.description")
      : state.step === "preview"
        ? t("transfer.import.previewDescription")
        : t("transfer.import.doneDescription");

  return (
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent
        closeLabel={t("cancel")}
        closeDisabled={pending}
        className="flex flex-col gap-0 p-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:max-h-[calc(100dvh-4rem)] sm:max-w-lg"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef.current) return;

          event.preventDefault();
          returnFocusRef.current.focus();
        }}
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogHeader className="px-6 pt-6 pb-4 max-md:pr-14">
            <DialogTitle>{t("transfer.import.title")}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-1 pb-4">
            {state.step === "choose" ? (
              <ImportChooseStep
                state={state}
                collections={collections}
                dispatch={dispatch}
                fileInputRef={fileInputRef}
                nameInputRef={nameInputRef}
                blockedHint={hintKey ? { id: hintId, text: t(hintKey) } : null}
              />
            ) : null}
            {state.step === "preview" && state.report && state.file ? (
              <ImportPreviewStep
                report={state.report}
                fileName={state.file.name}
                targetMode={state.targetMode}
                targetName={targetName}
                targetLanguage={targetLanguage}
                errorMessage={state.error ? t(state.error.messageKey) : null}
              />
            ) : null}
            {state.step === "done" && state.result ? (
              <ImportDoneStep result={state.result} targetName={targetName} />
            ) : null}
          </div>
          <ImportFooter
            state={state}
            previewBlocked={previewBlocked}
            previewHintId={hintKey ? hintId : null}
            onBack={() => dispatch({ type: "back" })}
            onClose={() => requestOpenChange(false)}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
