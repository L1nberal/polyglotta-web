"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";
import { collectionErrorKey } from "./collection-errors";

/** Mirrors the server zod max(50); the server stays the authority. */
export const COLLECTION_NAME_MAX = 50;

export type NameSubmitOutcome = { ok: true } | { ok: false; code: string };

type CollectionNameDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "rename";
  /** Pre-filled value: the stored name, or the localized default name. */
  initialName: string;
  /** Overrides the default description line (plan 03-05 create-and-save hint). */
  description?: string;
  /** Overrides the submit label (plan 03-05 create-and-save). */
  submitLabel?: string;
  onSubmit: (name: string) => Promise<NameSubmitOutcome>;
  /** Where focus goes when the dialog closes; the dialog has no trigger of its own. */
  onCloseAutoFocus?: (event: Event) => void;
};

type FieldError = { kind: "client"; key: "required" | "tooLong" } | { kind: "server"; code: string };

/**
 * The name dialog shared by create and rename (Overlay contract). The input is
 * trimmed before validation; client checks send no request; a failure renders
 * catalog copy under the input and keeps the typed text. While a request is in
 * flight every way out of the dialog is blocked.
 */
export function CollectionNameDialog({
  open,
  onOpenChange,
  mode,
  initialName,
  description,
  submitLabel,
  onSubmit,
  onCloseAutoFocus,
}: CollectionNameDialogProps) {
  const t = useTranslations("collections");
  const authT = useTranslations("auth");
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialName);
  const [error, setError] = useState<FieldError | null>(null);
  const [pending, setPending] = useState(false);

  // Every open starts from the pre-filled name with a clean error state.
  useEffect(() => {
    if (open) {
      setValue(initialName);
      setError(null);
      setPending(false);
    }
  }, [open, initialName]);

  const trimmedLength = value.trim().length;
  const overLimit = trimmedLength > COLLECTION_NAME_MAX;

  function focusInput() {
    // After the re-render that sets aria-invalid, so assistive tech announces it.
    queueMicrotask(() => inputRef.current?.focus());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const name = value.trim();

    if (name.length === 0) {
      setError({ kind: "client", key: "required" });
      focusInput();
      return;
    }

    if (name.length > COLLECTION_NAME_MAX) {
      setError({ kind: "client", key: "tooLong" });
      focusInput();
      return;
    }

    // Renaming to the pre-filled name is a no-op. For the default collection the
    // pre-filled text is the localized label (its stored name is null), so sending
    // it would freeze that label as a real name (D-02) and could collide with
    // another collection of the same name.
    if (mode === "rename" && name === initialName.trim()) {
      onOpenChange(false);
      return;
    }

    setPending(true);
    setError(null);

    const outcome = await onSubmit(name);

    if (outcome.ok) {
      setPending(false);
      onOpenChange(false);
      return;
    }

    setPending(false);
    setError({ kind: "server", code: outcome.code });
    focusInput();
  }

  const errorMessage =
    error === null
      ? null
      : error.kind === "client"
        ? t(`name.errors.${error.key}`)
        : t(collectionErrorKey(error.code));

  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent
        closeLabel={t("cancel")}
        closeDisabled={pending}
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              {mode === "create" ? t("name.createTitle") : t("name.renameTitle")}
            </DialogTitle>
            <DialogDescription className={description ? undefined : "sr-only"}>
              {description ?? t("name.label")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${errorId}-name`}>{t("name.label")}</Label>
            <Input
              ref={inputRef}
              id={`${errorId}-name`}
              value={value}
              readOnly={pending}
              placeholder={t("name.placeholder")}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              autoComplete="off"
              className="max-md:h-11 md:h-9"
              onChange={(event) => setValue(event.target.value)}
            />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {errorMessage ? (
                  <p id={errorId} role="alert" className="break-words text-sm text-destructive">
                    {errorMessage}
                  </p>
                ) : null}
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm text-muted-foreground",
                  overLimit && "text-destructive",
                )}
              >
                {t("name.counter", { count: trimmedLength })}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending
                ? authT("pending")
                : (submitLabel ?? (mode === "create" ? t("name.create") : t("name.save")))}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
