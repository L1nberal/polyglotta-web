/** The h1 of the collection page: the last-resort focus target. */
const TITLE_ID = "page-title";

/** Longest we wait for the refreshed list to drop the deleted row before focusing anyway. */
const SETTLE_TIMEOUT_MS = 5_000;

/**
 * The element to focus after a card row disappears: the row now at the deleted
 * row's index (its next sibling), else the previous row, else the h1. Read it
 * from the DOM before the refresh removes the row.
 */
export function neighbourFocusTarget(rowId: string): string {
  const row = document.getElementById(rowId);

  return row?.nextElementSibling?.id || row?.previousElementSibling?.id || TITLE_ID;
}

/** A dialog that Radix has closed but not yet unmounted (exit animation). */
const CLOSED_DIALOG = '[role="dialog"][data-state="closed"], [role="alertdialog"][data-state="closed"]';

/** The cancel function of the one live watcher, or null (WR-08: only one at a time). */
let activeWatcher: (() => void) | null = null;

/**
 * Whether focus is lost: nothing (or the body) is focused, the focused element
 * left the document, it sits inside the removed row, or it sits inside a dialog
 * that is closing. Focus in any other element is the learner's own choice.
 */
function focusIsOrphaned(removedRow: Element | null): boolean {
  const active = document.activeElement;

  if (!active || active === document.body || !active.isConnected) {
    return true;
  }

  if (removedRow?.contains(active)) {
    return true;
  }

  return active.closest(CLOSED_DIALOG) !== null;
}

/**
 * Focuses `targetId` once the refreshed list no longer contains `removedId`
 * (the transition that removes the row settled), falling back to the h1 when
 * the target is gone too. On that path focus moves only when it is orphaned (see
 * focusIsOrphaned), so a slow refresh never pulls focus away from an element the
 * learner has since moved to (another field, an open dialog). If the row is never
 * removed (the refresh failed or is slow) the timeout focuses the target only
 * while focus is still on the body, so focus is never lost to the body either.
 * Only one watcher is live at a time: starting one cancels the previous, and a
 * stale cancel function never cancels a newer watcher. The row that started
 * the refresh unmounts in the very commit that settles it, so this cannot live
 * in that row's own effects: it watches the document instead. Returns a cancel
 * function.
 */
export function focusAfterRemoval(
  removedId: string,
  targetId: string,
  timeoutMs: number = SETTLE_TIMEOUT_MS,
): () => void {
  activeWatcher?.();
  activeWatcher = null;

  function focusTarget() {
    (document.getElementById(targetId) ?? document.getElementById(TITLE_ID))?.focus();
  }

  // After removal getElementById finds nothing, so the row is captured now to answer
  // "is focus inside the removed row".
  const removedRow = document.getElementById(removedId);

  if (removedRow === null) {
    focusTarget();

    return () => {};
  }

  const observer = new MutationObserver(() => {
    if (document.getElementById(removedId) === null) {
      cancel();

      if (focusIsOrphaned(removedRow)) {
        focusTarget();
      }
    }
  });

  function cancel() {
    observer.disconnect();
    clearTimeout(timer);

    if (activeWatcher === cancel) {
      activeWatcher = null;
    }
  }

  function onTimeout() {
    cancel();

    // Timed out with the row still there: only rescue focus from the body.
    if (!document.activeElement || document.activeElement === document.body) {
      focusTarget();
    }
  }

  observer.observe(document.body, { childList: true, subtree: true });
  // Declared after the functions that clear it; none of them can run before this line.
  const timer = setTimeout(onTimeout, timeoutMs);
  activeWatcher = cancel;

  return cancel;
}
