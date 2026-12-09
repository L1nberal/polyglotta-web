/**
 * jsdom helpers for the shadcn (Radix) Select (D-27). jsdom lacks the pointer
 * capture methods, scrollIntoView and ResizeObserver that Radix Select calls,
 * so call installSelectPolyfills() (e.g. in a beforeAll) before rendering one.
 * The helpers drive the Select the way a keyboard user does: Enter on the
 * trigger opens it without pointer events.
 */
import { fireEvent, screen, within } from "@testing-library/react";

/** Define each missing API; never overwrite a stub or spy a test installed. */
export function installSelectPolyfills(): void {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  if (typeof proto.hasPointerCapture !== "function") {
    proto.hasPointerCapture = () => false;
  }
  if (typeof proto.setPointerCapture !== "function") {
    proto.setPointerCapture = () => {};
  }
  if (typeof proto.releasePointerCapture !== "function") {
    proto.releasePointerCapture = () => {};
  }
  if (typeof proto.scrollIntoView !== "function") {
    proto.scrollIntoView = () => {};
  }
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
}

/** Opens the Select with Enter on its trigger. */
export function openSelect(trigger: HTMLElement): void {
  fireEvent.keyDown(trigger, { key: "Enter" });
}

/** The open list (the portalled listbox). */
function listbox(): HTMLElement {
  return screen.getByRole("listbox");
}

/** Opens the Select, returns the option texts in order and closes it with Escape. */
export function optionLabels(trigger: HTMLElement): string[] {
  openSelect(trigger);
  const list = listbox();
  const labels = within(list)
    .getAllByRole("option")
    .map((option) => option.textContent ?? "");
  fireEvent.keyDown(list, { key: "Escape" });
  return labels;
}

/** Opens the Select and clicks the option whose accessible name is `label`. */
export function chooseOption(trigger: HTMLElement, label: string): void {
  openSelect(trigger);
  fireEvent.click(within(listbox()).getByRole("option", { name: label }));
}

/** The text the trigger shows (the chosen label). */
export function selectedLabel(trigger: HTMLElement): string {
  return trigger.textContent ?? "";
}
