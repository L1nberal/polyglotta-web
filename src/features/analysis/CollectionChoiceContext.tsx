"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import { collectionDisplayName } from "@/features/collections/displayName";
import type { CollectionSummary } from "@/features/collections/types";

export type CollectionChoice = {
  /** Every collection in API order (default first); null when the list failed to load. */
  collections: CollectionSummary[] | null;
  /** The collection the next save goes to; null when there is none to choose. */
  selectedId: string | null;
  selected: CollectionSummary | null;
  /** The name a learner sees (localized default name while the stored name is null). */
  nameOf: (collection: CollectionSummary) => string;
  /** Selects a listed collection; an unknown id (such as the sentinel) is ignored. */
  select: (id: string) => void;
  /** Appends a freshly created collection and selects it. */
  add: (collection: CollectionSummary) => void;
  /** Drops a collection the server no longer knows and reselects the default. */
  remove: (id: string) => void;
};

type ChoiceState = { list: CollectionSummary[] | null; selectedId: string | null };

const CollectionChoiceContext = createContext<CollectionChoice | null>(null);

function defaultIdOf(list: CollectionSummary[] | null): string | null {
  if (!list) return null;

  return list.find((collection) => collection.isDefault)?.id ?? list[0]?.id ?? null;
}

type CollectionChoiceProviderProps = {
  /** The server-fetched list; null when the fetch failed. Read once per mount. */
  collections: CollectionSummary[] | null;
  children: ReactNode;
};

/**
 * Holds which collection the analysis screen saves into. The choice starts on
 * the default collection on every mount and is never persisted (D-06). The
 * server list is the source of truth on the next visit.
 */
export function CollectionChoiceProvider({ collections, children }: CollectionChoiceProviderProps) {
  const t = useTranslations("collections");
  const [state, setState] = useState<ChoiceState>(() => ({
    list: collections,
    selectedId: defaultIdOf(collections),
  }));

  const select = useCallback((id: string) => {
    setState((current) =>
      current.list?.some((collection) => collection.id === id)
        ? { ...current, selectedId: id }
        : current,
    );
  }, []);

  const add = useCallback((collection: CollectionSummary) => {
    setState((current) => ({
      list: [...(current.list ?? []).filter((item) => item.id !== collection.id), collection],
      selectedId: collection.id,
    }));
  }, []);

  const remove = useCallback((id: string) => {
    setState((current) => {
      if (!current.list) return current;

      const list = current.list.filter((collection) => collection.id !== id);

      return {
        list,
        selectedId: current.selectedId === id ? defaultIdOf(list) : current.selectedId,
      };
    });
  }, []);

  const defaultName = t("defaultName");
  const nameOf = useCallback(
    (collection: CollectionSummary) => collectionDisplayName(collection.name, defaultName),
    [defaultName],
  );

  const value = useMemo<CollectionChoice>(
    () => ({
      collections: state.list,
      selectedId: state.selectedId,
      selected: state.list?.find((collection) => collection.id === state.selectedId) ?? null,
      nameOf,
      select,
      add,
      remove,
    }),
    [state, nameOf, select, add, remove],
  );

  return <CollectionChoiceContext.Provider value={value}>{children}</CollectionChoiceContext.Provider>;
}

/** The collection choice, or null when no provider is mounted (the bar then cannot save). */
export function useCollectionChoice(): CollectionChoice | null {
  return useContext(CollectionChoiceContext);
}
