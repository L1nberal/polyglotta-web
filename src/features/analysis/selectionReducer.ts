/**
 * The learner's word selection, held as a set of entry ids so every occurrence
 * of one entry (passage and list alike) shares a single piece of state. Pure:
 * no React, no DOM. A new Set is returned on every change so React re-renders.
 */
export type SelectionAction =
  { type: "toggle"; entryId: number } | { type: "clear" } | { type: "reset" };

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
    case "clear":
    case "reset":
      return state.size === 0 ? state : new Set<number>();
    default:
      return state;
  }
}
