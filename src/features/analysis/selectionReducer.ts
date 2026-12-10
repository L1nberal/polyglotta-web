/**
 * The learner's word selection, held as a set of entry ids so every occurrence
 * of one entry (passage and list alike) shares a single piece of state. Pure:
 * no React, no DOM. A new Set is returned on every change so React re-renders.
 */
import { remapIds } from "./remapSelection";

export type SelectionAction =
  | { type: "toggle"; entryId: number }
  | { type: "clear" }
  | { type: "reset" }
  /** A continued scan renumbered the entries: follow each selected entry to its new id. */
  | { type: "remap"; map: ReadonlyMap<number, number> };

export const initialSelection: ReadonlySet<number> = new Set<number>();

export function selectionReducer(
  state: ReadonlySet<number>,
  action: SelectionAction,
): ReadonlySet<number> {
  switch (action.type) {
    case "toggle": {
      const next = new Set(state);
      if (next.has(action.entryId)) next.delete(action.entryId);
      else next.add(action.entryId);
      return next;
    }
    case "remap":
      return remapIds(state, action.map);
    case "clear":
    case "reset":
      return state.size === 0 ? state : new Set<number>();
    default:
      return state;
  }
}
