"use client";

import { useId } from "react";
import type { ChangeEvent, RefObject } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

type ImportFilePickerProps = {
  file: File | null;
  disabled: boolean;
  /** Catalog copy for a file error, already localized; null when there is none. */
  errorMessage: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
};

/**
 * The file control of the choose step. A label styled as an outline button
 * around a visually hidden (still focusable) file input: the browser's own
 * control is drawn in the browser's language and cannot show a File kept in
 * state after Back, so the name line comes from the catalog and the state.
 */
export function ImportFilePicker({ file, disabled, errorMessage, inputRef, onFile }: ImportFilePickerProps) {
  const t = useTranslations("collections");
  const id = useId();
  const nameId = `${id}-file-name`;
  const helpId = `${id}-file-help`;
  const errorId = `${id}-file-error`;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];

    // Cancelling the picker clears the input in some browsers; the held file stays.
    if (chosen) onFile(chosen);

    // Lets the learner pick the same file again after fixing it.
    event.target.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label
          aria-disabled={disabled || undefined}
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "cursor-pointer max-md:h-11 max-sm:w-full has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/80",
            disabled && "pointer-events-none opacity-50",
          )}
        >
          <Upload aria-hidden="true" />
          {file ? t("transfer.import.fileButtonChange") : t("transfer.import.fileButton")}
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx"
            className="sr-only"
            disabled={disabled}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={[nameId, helpId, errorMessage ? errorId : null].filter(Boolean).join(" ")}
            onChange={handleChange}
          />
        </label>
        <p id={nameId} className={cn("min-w-0 break-all text-sm", !file && "text-muted-foreground")}>
          {file ? file.name : t("transfer.import.fileNone")}
        </p>
      </div>
      <p id={helpId} className="text-sm text-muted-foreground">
        {t("transfer.import.fileHelp")}
      </p>
      {errorMessage ? (
        <p id={errorId} role="alert" className="break-words text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
