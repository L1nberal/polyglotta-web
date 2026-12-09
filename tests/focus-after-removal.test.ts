// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusAfterRemoval } from "@/features/collections/focus-after-removal";

function mount() {
  document.body.innerHTML = `
    <h1 id="page-title" tabindex="-1">Title</h1>
    <ul>
      <li id="card-a" tabindex="-1">a</li>
      <li id="card-b" tabindex="-1">b</li>
    </ul>
    <input id="elsewhere" />
  `;
}

beforeEach(() => {
  vi.useFakeTimers();
  mount();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("focusAfterRemoval (WR-04)", () => {
  it("focuses the target as soon as the removed row leaves the document", async () => {
    focusAfterRemoval("card-a", "card-b", 5_000);

    document.getElementById("card-a")!.remove();
    await vi.advanceTimersByTimeAsync(0);

    expect(document.activeElement).toBe(document.getElementById("card-b"));
  });

  it("falls back to the h1 when the target row is gone too", async () => {
    focusAfterRemoval("card-a", "card-gone", 5_000);

    document.getElementById("card-a")!.remove();
    await vi.advanceTimersByTimeAsync(0);

    expect(document.activeElement).toBe(document.getElementById("page-title"));
  });

  it("on timeout with the row still present, rescues focus from the body", async () => {
    focusAfterRemoval("card-a", "card-b", 5_000);

    await vi.advanceTimersByTimeAsync(5_000);

    expect(document.activeElement).toBe(document.getElementById("card-b"));
  });

  it("on timeout with the row still present, never steals focus from another element", async () => {
    focusAfterRemoval("card-a", "card-b", 5_000);
    const other = document.getElementById("elsewhere") as HTMLInputElement;
    other.focus();

    await vi.advanceTimersByTimeAsync(5_000);

    expect(document.activeElement).toBe(other);
  });

  it("does nothing after it is cancelled", async () => {
    const cancel = focusAfterRemoval("card-a", "card-b", 5_000);

    cancel();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(document.activeElement).toBe(document.body);
  });
});

describe("focusAfterRemoval observer guard and single watcher (WR-08)", () => {
  const cancels: Array<() => void> = [];

  function watch(removedId: string, targetId: string) {
    const cancel = focusAfterRemoval(removedId, targetId, 5_000);
    cancels.push(cancel);

    return cancel;
  }

  async function removeAndFlush(id: string) {
    document.getElementById(id)!.remove();
    await vi.advanceTimersByTimeAsync(0);
  }

  function appendWithInner(attributes: Record<string, string>, tag = "input") {
    const wrapper = document.createElement("div");

    for (const [name, value] of Object.entries(attributes)) {
      wrapper.setAttribute(name, value);
    }

    const inner = document.createElement(tag);
    wrapper.appendChild(inner);
    document.body.appendChild(wrapper);

    return inner as HTMLElement;
  }

  afterEach(() => {
    for (const cancel of cancels.splice(0)) cancel();
  });

  it("keeps focus on an element the learner has moved to", async () => {
    watch("card-a", "card-b");
    const other = document.getElementById("elsewhere") as HTMLInputElement;
    other.focus();

    await removeAndFlush("card-a");

    expect(document.activeElement).toBe(other);
  });

  it("keeps focus inside an open dialog", async () => {
    const input = appendWithInner({ role: "dialog", "data-state": "open" });
    input.focus();
    watch("card-a", "card-b");

    await removeAndFlush("card-a");

    expect(document.activeElement).toBe(input);
  });

  it("keeps focus inside a non-dialog element that merely has data-state closed", async () => {
    const input = appendWithInner({ "data-state": "closed" });
    input.focus();
    watch("card-a", "card-b");

    await removeAndFlush("card-a");

    expect(document.activeElement).toBe(input);
  });

  it("takes focus back from a closed alertdialog", async () => {
    const button = appendWithInner({ role: "alertdialog", "data-state": "closed" }, "button");
    button.focus();
    expect(document.activeElement).toBe(button);
    watch("card-a", "card-b");

    await removeAndFlush("card-a");

    expect(document.activeElement).toBe(document.getElementById("card-b"));
  });

  it("takes focus back from inside the removed row", async () => {
    const button = document.createElement("button");
    document.getElementById("card-a")!.appendChild(button);
    button.focus();
    expect(document.activeElement).toBe(button);
    watch("card-a", "card-b");

    await removeAndFlush("card-a");

    expect(document.activeElement).toBe(document.getElementById("card-b"));
  });

  it("a new watcher cancels the previous one", async () => {
    watch("card-a", "card-b");
    watch("card-b", "page-title");

    await removeAndFlush("card-a");
    expect(document.activeElement).toBe(document.body);

    await removeAndFlush("card-b");
    expect(document.activeElement).toBe(document.getElementById("page-title"));
  });

  it("a stale cancel does not cancel the newer watcher", async () => {
    const first = watch("card-a", "card-b");
    watch("card-b", "page-title");

    first();
    await removeAndFlush("card-b");

    expect(document.activeElement).toBe(document.getElementById("page-title"));
  });
});
