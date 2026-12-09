"use client";

import { useId, useRef } from "react";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CollectionSummary } from "@/features/collections/types";
import type { CollectionChoice } from "./CollectionChoiceContext";

/** Reserved item value: never a UUID, never passed to select() or to a save. */
export const NEW_COLLECTION_VALUE = "__new_collection__";

type CollectionSelectProps = {
  choice: CollectionChoice;
  /** True while a save is in flight. */
  disabled: boolean;
  onSelect: (id: string) => void;
  /**
   * The "+ New collection" item was chosen (D-07); the shown value does not change.
   * Called after the list has closed and focus is back on the trigger, so the
   * caller can open a dialog without the list's own focus return undoing it.
   */
  onNewCollection: () => void;
};

/**
 * The "Save to" control of the selection bar (D-05): one item per collection
 * in API order, the default labelled with its "(default)" suffix, then a
 * separator and the "+ New collection" sentinel. The Select stays controlled by
 * the chosen id, so picking the sentinel never leaves it showing "+ New
 * collection"; the action is deferred to the list's close so its focus return
 * to the trigger runs before the name dialog takes focus. When the list failed
 * to load it is replaced by the load error and nothing can be chosen.
 */
export function CollectionSelect({
  choice,
  disabled,
  onSelect,
  onNewCollection,
}: CollectionSelectProps) {
  const t = useTranslations("analysis");
  const collectionsT = useTranslations("collections");
  const selectId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pendingNewCollection = useRef(false);

  if (!choice.collections) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("collectionsError")}
      </p>
    );
  }

  // One label for the trigger and the items.
  const labelOf = (collection: CollectionSummary) => {
    const name = choice.nameOf(collection);

    return collection.isDefault ? collectionsT("defaultOption", { name }) : name;
  };

  return (
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <Label htmlFor={selectId} className="shrink-0 text-sm font-semibold">
        {t("saveTo")}
      </Label>
      <Select
        value={choice.selectedId ?? ""}
        disabled={disabled}
        onValueChange={(value) => {
          if (value === NEW_COLLECTION_VALUE) {
            pendingNewCollection.current = true;
            return;
          }

          onSelect(value);
        }}
      >
        <SelectTrigger
          id={selectId}
          ref={triggerRef}
          className="w-full sm:w-auto sm:min-w-56 sm:max-w-80"
        >
          <SelectValue>{choice.selected ? labelOf(choice.selected) : null}</SelectValue>
        </SelectTrigger>
        <SelectContent
          onCloseAutoFocus={(event) => {
            if (!pendingNewCollection.current) return;

            pendingNewCollection.current = false;
            event.preventDefault();
            triggerRef.current?.focus();
            onNewCollection();
          }}
        >
          {choice.collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id}>
              {labelOf(collection)}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={NEW_COLLECTION_VALUE}>{t("newCollectionOption")}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
