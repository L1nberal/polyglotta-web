"use client";

import { useId } from "react";
import type { RefObject } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "cn";

/** A collection the learner can import into; `displayName` is already localized. */
export type ImportCollectionChoice = { id: string; displayName: string; isDefault: boolean };

type CollectionSelectFieldProps = {
  collectionId: string;
  collections: readonly ImportCollectionChoice[];
  disabled: boolean;
  onCollection: (collectionId: string) => void;
};

/**
 * The control under the "existing collection" radio: a labelled Select of the
 * learner's collections in page order, the default one labelled with its
 * "(default)" suffix. `SelectValue` gets explicit children so the label is in
 * the server HTML.
 */
export function CollectionSelectField({
  collectionId,
  collections,
  disabled,
  onCollection,
}: CollectionSelectFieldProps) {
  const t = useTranslations("collections");
  const selectId = useId();
  const selected = collections.find((collection) => collection.id === collectionId);

  const labelOf = (collection: ImportCollectionChoice) =>
    collection.isDefault ? t("defaultOption", { name: collection.displayName }) : collection.displayName;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={selectId}>{t("transfer.import.collectionLabel")}</Label>
      <Select value={collectionId} onValueChange={onCollection} disabled={disabled}>
        <SelectTrigger id={selectId} className="w-full">
          <SelectValue>{selected ? labelOf(selected) : null}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id}>
              {labelOf(collection)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

type NewNameFieldProps = {
  value: string;
  /** The longest name the server accepts; the counter turns red above it. */
  max: number;
  /** Catalog copy for a name error, already localized; null when there is none. */
  errorMessage: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  disabled: boolean;
  onChange: (name: string) => void;
};

/**
 * The control under the "new collection" radio: the name input, its live
 * counter and its error line, behaving like the create-collection dialog.
 */
export function NewNameField({ value, max, errorMessage, inputRef, disabled, onChange }: NewNameFieldProps) {
  const t = useTranslations("collections");
  const id = useId();
  const errorId = `${id}-error`;
  const length = value.trim().length;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${id}-name`}>{t("transfer.import.newNameLabel")}</Label>
      <Input
        ref={inputRef}
        id={`${id}-name`}
        value={value}
        readOnly={disabled}
        placeholder={t("name.placeholder")}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? errorId : undefined}
        autoComplete="off"
        className="max-md:h-11 md:h-9"
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {errorMessage ? (
            <p id={errorId} role="alert" className="break-words text-sm text-destructive">
              {errorMessage}
            </p>
          ) : null}
        </div>
        <span className={cn("shrink-0 text-sm text-muted-foreground", length > max && "text-destructive")}>
          {t("name.counter", { count: length })}
        </span>
      </div>
    </div>
  );
}
