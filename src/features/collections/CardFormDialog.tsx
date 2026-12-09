"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import type { FormEvent, RefObject } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SupportedLanguage } from "@/features/analysis/types";
import { cardErrorKey } from "./collection-errors";
import { createCard, updateCard } from "./collections-api";
import { CardFormFields } from "./CardFormFields";
import type { CardFieldRefs } from "./CardFormFields";
import { DuplicateWarning } from "./DuplicateWarning";
import type { Card, CardBody } from "./types";
import { EMPTY_CARD_VALUES, useCardForm } from "./useCardForm";
import type { CardFormValues, CardTextField } from "./useCardForm";

/** Pre-fill for edit mode: null text becomes "", null POS and level become Not specified. */
function valuesFromCard(card: Card): CardFormValues {
  return {
    word: card.word,
    phonetic: card.phonetic ?? "",
    meaning: card.meaning ?? "",
    example: card.example ?? "",
    pos: card.pos ?? "",
    cefr: card.cefr ?? "",
  };
}

type CardFormDialogProps = (
  | { mode: "add"; card?: undefined }
  | { mode: "edit"; card: Card }
) & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  locale: string;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** The server's word-level switch; false hides the Level field, the stored level is kept (G-05-12). */
  wordLevels?: boolean;
  /**
   * The control that opened the dialog. The dialog has no Radix trigger (it is
   * controlled by its host), so Radix cannot return focus on its own: this
   * element takes focus when the dialog closes.
   */
  returnFocusRef: RefObject<HTMLElement | null>;
  /** Called with the saved card after the dialog was asked to close. */
  onSaved: (card: Card) => void;
  /**
   * The edited card was removed elsewhere (CARD_NOT_FOUND). Called when the
   * learner dismisses the dialog, not before: the refreshed list drops the row
   * that hosts this dialog, so refreshing while it is open would swallow the
   * message. Focus then goes to the page h1.
   */
  onGone?: () => void;
};

/**
 * The one shared card form dialog for add and edit (D-11): a centered dialog from `sm`, a
 * full-screen sheet below it with pinned header and footer and a scrolling
 * body. A server duplicate answer saves nothing and shows the neutral warning
 * (D-10); the next submit then carries allowDuplicate. No AI call, no
 * auto-fill (D-09) and no image field (D-01). Closing discards typed text
 * without a confirmation (A5).
 */
export function CardFormDialog({
  mode,
  card,
  open,
  onOpenChange,
  collectionId,
  locale,
  targetLanguage,
  nativeLanguage,
  wordLevels = true,
  returnFocusRef,
  onSaved,
  onGone,
}: CardFormDialogProps) {
  const t = useTranslations("collections");
  const authT = useTranslations("auth");
  const idPrefix = useId();
  const viewTarget = useRef<string | null>(null);
  const gone = useRef(false);
  // The host re-renders with a new card object after every list refresh; only
  // opening the dialog may reset the form, never a refresh behind it.
  const cardRef = useRef(card);
  const warningRef = useRef<HTMLDivElement>(null);
  const fieldRefs: CardFieldRefs = {
    word: useRef<HTMLInputElement>(null),
    phonetic: useRef<HTMLInputElement>(null),
    meaning: useRef<HTMLTextAreaElement>(null),
    example: useRef<HTMLTextAreaElement>(null),
  };

  const cardId = card?.id;
  const send = useCallback(
    (body: CardBody) =>
      mode === "edit" && cardId !== undefined
        ? updateCard(collectionId, cardId, body)
        : createCard(collectionId, body),
    [mode, collectionId, cardId],
  );
  const form = useCardForm(send);
  const { reset, duplicate } = form;

  useEffect(() => {
    cardRef.current = card;
  });

  // Every open starts from the card (or blank) with a clean error and warning state.
  useEffect(() => {
    if (open) {
      gone.current = false;
      reset(cardRef.current ? valuesFromCard(cardRef.current) : EMPTY_CARD_VALUES);
    }
  }, [open, reset]);

  // A new warning appears directly above the pinned footer: bring it into view.
  useEffect(() => {
    if (duplicate) warningRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [duplicate]);

  function focusField(field: CardTextField) {
    // After the re-render that sets aria-invalid, so assistive tech announces it.
    queueMicrotask(() => fieldRefs[field].current?.focus());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = await form.submit();

    if (result.status === "invalid") {
      focusField(result.field);
    } else if (result.status === "saved") {
      onOpenChange(false);
      onSaved(result.card);
    }
  }

  // Every way out funnels through here so a removed-elsewhere card is noticed on dismissal.
  function requestOpenChange(next: boolean) {
    if (!next && form.errorCode === "CARD_NOT_FOUND") {
      gone.current = true;
      onGone?.();
    }

    onOpenChange(next);
  }

  function handleViewExisting(existingId: string) {
    viewTarget.current = existingId;
    onOpenChange(false);
  }

  // After "View existing card" the row takes focus; otherwise the opener does (UI-SPEC "Focus").
  function handleCloseAutoFocus(event: Event) {
    if (gone.current) {
      // The edited card's row (and its Edit button) is going away with the refresh.
      event.preventDefault();
      document.getElementById("page-title")?.focus();
      return;
    }

    const id = viewTarget.current;
    const row = id === null ? null : document.getElementById(`card-${id}`);

    viewTarget.current = null;

    if (row) {
      event.preventDefault();
      row.scrollIntoView?.({ block: "center" });
      row.focus({ preventScroll: true });
      return;
    }

    if (returnFocusRef.current) {
      event.preventDefault();
      returnFocusRef.current.focus();
    }
  }

  const pending = form.pending;
  const editing = mode === "edit";
  const title = t(editing ? "cards.form.editTitle" : "cards.form.addTitle");
  const submitLabel = pending
    ? authT("pending")
    : t(`cards.form.${editing ? "submitEdit" : "submitAdd"}${duplicate ? "Anyway" : ""}`);

  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : requestOpenChange(next))}>
      <DialogContent
        closeLabel={t("cancel")}
        closeDisabled={pending}
        className="flex flex-col gap-0 p-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:max-h-[calc(100dvh-4rem)] sm:max-w-lg"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 max-md:pr-14">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="sr-only">{title}</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-1 pb-4">
            {form.errorCode ? (
              <p role="alert" className="break-words text-sm text-destructive">
                {t(cardErrorKey(form.errorCode))}
              </p>
            ) : null}
            <CardFormFields
              idPrefix={idPrefix}
              values={form.values}
              errors={form.errors}
              readOnly={pending}
              targetLanguage={targetLanguage}
              nativeLanguage={nativeLanguage}
              fieldRefs={fieldRefs}
              wordLevels={wordLevels}
              onText={form.setField}
              onPos={(value) => form.setField("pos", value)}
              onCefr={(value) => form.setField("cefr", value)}
            />
            {/* Always mounted so the warning is announced when it appears; never role="alert". */}
            <div ref={warningRef} aria-live="polite">
              <DuplicateWarning
                existing={duplicate}
                collectionId={collectionId}
                locale={locale}
                onView={handleViewExisting}
              />
            </div>
          </div>
          <DialogFooter className="border-t px-6 py-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => requestOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
