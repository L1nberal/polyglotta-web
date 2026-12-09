// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flatten, loadCatalog } from "./helpers";
import { installMotionStubs, setReducedMotion } from "./helpers-motion";

vi.mock("next/navigation", () => ({ usePathname: () => "/en/analyze" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

installMotionStubs();
const { AppNav } = await import("@/features/shell/AppNav");
const { default: FirstEntryTour } = await import("@/features/tour/FirstEntryTour");
const { gsap } = await import("gsap");

const messages = loadCatalog("en");
const fetchSpy = vi.fn();

function Tour({
  mode = "first-run",
  returnFocusTo,
  onClose,
}: {
  mode?: "first-run" | "replay";
  returnFocusTo?: HTMLElement | null;
  onClose: () => void;
}) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <FirstEntryTour mode={mode} returnFocusTo={returnFocusTo} onClose={onClose} />
    </NextIntlClientProvider>
  );
}

function renderTour(props: Partial<Parameters<typeof Tour>[0]> = {}) {
  const onClose = props.onClose ?? vi.fn();
  const view = render(<Tour {...props} onClose={onClose} />);
  return { onClose, ...view };
}

/** Let Radix focus scope, popper and presence effects settle. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  fetchSpy.mockReset();
  fetchSpy.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchSpy);
  document.body.innerHTML = `
    <main>
      <h1 tabindex="-1">Analyze</h1>
      <div data-tour="input"></div>
      <textarea>My own passage</textarea>
    </main>`;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setReducedMotion(false);
});

function nextButton() {
  return screen.getByRole("button", { name: /^(Next|Done)$/ });
}

describe("FirstEntryTour (ONBD-03)", () => {
  it("opens on step 1 with the counter and title, focus on Next", async () => {
    renderTour();
    await settle();

    expect(screen.getByRole("dialog", { name: "Start with some text" })).toBeTruthy();
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
    expect(document.activeElement).toBe(nextButton());
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("Next shows step 2 and keeps focus on the same button; Back returns to step 1", async () => {
    renderTour();
    await settle();

    const next = nextButton();
    fireEvent.click(next);
    await settle();

    expect(screen.getByText("Step 2 of 5")).toBeTruthy();
    expect(screen.getByText("Scan it")).toBeTruthy();
    expect(nextButton()).toBe(next);
    expect(document.activeElement).toBe(next);

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await settle();

    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
  });

  it("an outside pointerdown does not close the tour", async () => {
    const { onClose } = renderTour();
    await settle();

    fireEvent.pointerDown(document.body);
    await settle();

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Escape closes as skip: one POST /api/tour/complete, onClose once, focus on the h1", async () => {
    const { onClose } = renderTour();
    await settle();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await settle();

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url).endsWith("/api/tour/complete")).toBe(true);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.body).toBe("{}");
    expect(document.activeElement).toBe(document.querySelector("main h1"));
  });

  it("Skip tour sends one POST", async () => {
    const { onClose } = renderTour();
    await settle();

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    await settle();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("Done on step 5 sends one POST", async () => {
    const { onClose } = renderTour();
    await settle();

    for (let step = 0; step < 4; step += 1) {
      fireEvent.click(nextButton());
      await settle();
    }

    expect(screen.getByText("Step 5 of 5")).toBeTruthy();
    expect(nextButton().textContent).toBe("Done");

    fireEvent.click(nextButton());
    await settle();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a failing request is silent: no alert, no throw, the tour stays closed", async () => {
    fetchSpy.mockRejectedValue(new TypeError("network down"));
    const { onClose } = renderTour();
    await settle();

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    await settle();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never changes the learner's work: textarea intact and only the seen route is called (T-06-23)", async () => {
    renderTour();
    await settle();

    for (let step = 0; step < 4; step += 1) {
      fireEvent.click(nextButton());
      await settle();
    }
    fireEvent.click(nextButton());
    await settle();

    expect(document.querySelector("textarea")?.value).toBe("My own passage");
    expect(fetchSpy.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringMatching(/\/api\/tour\/complete$/),
    ]);
  });
  it("announces each step in a polite live region, including the first", async () => {
    renderTour();
    await settle();

    const region = document.querySelector('[aria-live="polite"]')!;
    expect(region.getAttribute("aria-atomic")).toBe("true");
    expect(region.textContent).toBe("Step 1 of 5: Start with some text");

    fireEvent.click(nextButton());
    await settle();

    expect(region.textContent).toBe("Step 2 of 5: Scan it");
  });

  it("ArrowRight and ArrowLeft move between steps; ArrowRight on step 5 closes and posts once", async () => {
    const { onClose } = renderTour();
    await settle();

    fireEvent.keyDown(nextButton(), { key: "ArrowRight" });
    await settle();
    expect(screen.getByText("Step 2 of 5")).toBeTruthy();

    fireEvent.keyDown(nextButton(), { key: "ArrowLeft" });
    await settle();
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();

    for (let step = 0; step < 4; step += 1) {
      fireEvent.keyDown(nextButton(), { key: "ArrowRight" });
      await settle();
    }
    expect(screen.getByText("Step 5 of 5")).toBeTruthy();

    fireEvent.keyDown(nextButton(), { key: "ArrowRight" });
    await settle();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("Tab and Shift+Tab loop inside the popover (Skip tour and Next on step 1)", async () => {
    renderTour();
    await settle();

    const skip = screen.getByRole("button", { name: "Skip tour" });
    expect(document.activeElement).toBe(nextButton());

    fireEvent.keyDown(nextButton(), { key: "Tab" });
    expect(document.activeElement).toBe(skip);

    fireEvent.keyDown(skip, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(nextButton());
  });

  it("replay mode never calls the API and returns focus to the given element", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Help";
    document.body.appendChild(trigger);

    for (const close of ["skip", "done", "escape"] as const) {
      const { onClose, unmount } = renderTour({ mode: "replay", returnFocusTo: trigger });
      await settle();

      if (close === "skip") {
        fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
      } else if (close === "done") {
        for (let step = 0; step < 4; step += 1) {
          fireEvent.click(nextButton());
          await settle();
        }
        fireEvent.click(nextButton());
      } else {
        fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      }
      await settle();

      expect(onClose, close).toHaveBeenCalledTimes(1);
      expect(document.activeElement, close).toBe(trigger);
      unmount();
      trigger.blur();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

type Rect = { left: number; top: number; width: number; height: number };

/** jsdom has no layout: make an element count as on screen and give it a rect. */
function placeOnScreen(element: Element, rect: Rect = { left: 100, top: 200, width: 120, height: 40 }) {
  Object.defineProperty(element, "getClientRects", { configurable: true, value: () => [{}] });
  (element as HTMLElement).getBoundingClientRect = () =>
    ({
      ...rect,
      x: rect.left,
      y: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      toJSON: () => ({}),
    }) as DOMRect;
}

function addTarget(name: string, tag = "button", text = name): HTMLElement {
  const element = document.createElement(tag);
  element.setAttribute("data-tour", name);
  element.textContent = text;
  document.querySelector("main")!.appendChild(element);
  return element;
}

const cutoutNode = () => document.body.querySelector<HTMLElement>("[data-tour-cutout]");
const blockerNode = () => document.body.querySelector<HTMLElement>("[data-tour-blocker]");

async function goToStep(step: number) {
  for (let index = 1; index < step; index += 1) {
    fireEvent.click(nextButton());
    await settle();
  }
}

describe("FirstEntryTour spotlight (D-16, D-20)", () => {
  it("step 2 dims the page and glides a cut-out onto the real Scan button, scrolled into view first", async () => {
    const scan = addTarget("scan", "button", "Scan text");
    placeOnScreen(scan);
    const scrollIntoView = vi.fn();
    scan.scrollIntoView = scrollIntoView;
    const to = vi.spyOn(gsap, "to");

    renderTour();
    await settle();

    expect(cutoutNode()).not.toBeNull();
    expect(blockerNode()).not.toBeNull();
    expect(cutoutNode()!.parentElement).toBe(document.body);

    await goToStep(2);

    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
    const cutout = cutoutNode()!;
    expect(to).toHaveBeenCalledWith(
      cutout,
      expect.objectContaining({ x: 92, y: 192, width: 136, height: 56, duration: 0.35, ease: "power2.inOut" }),
    );
  });

  it("a click on the blocker leaves the popover open and sends no request (T-06-24)", async () => {
    const { onClose } = renderTour();
    await settle();

    const blocker = blockerNode()!;
    fireEvent.pointerDown(blocker);
    fireEvent.click(blocker);
    await settle();

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(blocker.getAttribute("aria-hidden")).toBe("true");
  });

  it("under reduced motion the cut-out jumps with gsap.set and no tween is created", async () => {
    setReducedMotion(true);
    const scan = addTarget("scan", "button", "Scan text");
    placeOnScreen(scan);
    const to = vi.spyOn(gsap, "to");
    const set = vi.spyOn(gsap, "set");

    renderTour();
    await settle();
    await goToStep(2);

    const cutout = cutoutNode()!;
    expect(to).not.toHaveBeenCalledWith(cutout, expect.anything());
    expect(set).toHaveBeenCalledWith(cutout, expect.objectContaining({ width: 136, height: 56 }));
    expect(cutout.style.width).toBe("136px");
    expect(cutout.style.height).toBe("56px");
    expect(cutout.style.transform).toContain("92px");
  });

  it("a step with no visible target dims the whole screen with a 0x0 cut-out at the centre", async () => {
    renderTour();
    await settle();
    await goToStep(3);

    const cutout = cutoutNode()!;
    expect(cutout.style.width).not.toBe("");
    expect(parseFloat(cutout.style.width)).toBe(0);
    expect(parseFloat(cutout.style.height)).toBe(0);
  });

  it("Skip tour, Escape and Done remove the blocker and the cut-out (T-06-25)", async () => {
    for (const close of ["skip", "escape", "done"] as const) {
      const { unmount } = renderTour();
      await settle();
      expect(blockerNode(), close).not.toBeNull();

      if (close === "skip") {
        fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
      } else if (close === "escape") {
        fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      } else {
        await goToStep(5);
        fireEvent.click(nextButton());
      }
      await settle();

      expect(blockerNode(), close).toBeNull();
      expect(cutoutNode(), close).toBeNull();
      unmount();
    }
  });
});

describe("FirstEntryTour targets and previews (D-16, UI-SPEC A3/A4)", () => {
  function renderNav() {
    const catalog = flatten(messages);
    return render(
      <AppNav
        locale="en"
        labels={{
          main: catalog["nav.mainLabel"]!,
          analyze: catalog["nav.analyze"]!,
          collections: catalog["nav.collections"]!,
        }}
      />,
    );
  }

  const previewNode = () => document.body.querySelector<HTMLElement>("[data-tour-preview]");

  it("only the Collections link carries data-tour in AppNav", () => {
    const { container } = renderNav();

    const tagged = Array.from(container.querySelectorAll("[data-tour]"));
    expect(tagged).toHaveLength(1);
    expect(tagged[0]).toBe(screen.getByRole("link", { name: "Collections" }));
    expect(tagged[0]!.getAttribute("data-tour")).toBe("collections");
  });

  it("on the idle screen steps 3 and 4 are centered with an aria-hidden preview, and step 5 spotlights Collections", async () => {
    placeOnScreen(addTarget("scan", "button", "Scan text"));
    const { container: nav } = renderNav();
    const collections = nav.querySelector<HTMLElement>('[data-tour="collections"]')!;
    placeOnScreen(collections, { left: 300, top: 10, width: 90, height: 20 });
    const to = vi.spyOn(gsap, "to");

    renderTour();
    await settle();
    await goToStep(3);

    const words = previewNode();
    expect(words?.getAttribute("data-tour-preview")).toBe("words");
    expect(words?.getAttribute("aria-hidden")).toBe("true");
    expect(words?.querySelectorAll("button, a, input, [tabindex]")).toHaveLength(0);

    await goToStep(2);
    const save = previewNode();
    expect(save?.getAttribute("data-tour-preview")).toBe("save");
    expect(save?.getAttribute("aria-hidden")).toBe("true");
    expect(save?.textContent).toContain("Saved");
    expect(save?.querySelectorAll("button, a, input, [tabindex]")).toHaveLength(0);

    await goToStep(2);
    expect(screen.getByText("Step 5 of 5")).toBeTruthy();
    expect(previewNode()).toBeNull();
    expect(to).toHaveBeenLastCalledWith(
      cutoutNode(),
      expect.objectContaining({ x: 292, y: 2, width: 106, height: 36 }),
    );
  });

  it("on a result screen with visible Words and Save targets steps 3 and 4 show no preview and spotlight them", async () => {
    placeOnScreen(addTarget("words", "section", "Words"), { left: 20, top: 120, width: 300, height: 400 });
    placeOnScreen(addTarget("save", "button", "Save words"), { left: 40, top: 560, width: 100, height: 36 });
    const to = vi.spyOn(gsap, "to");

    renderTour();
    await settle();
    await goToStep(3);

    expect(previewNode()).toBeNull();
    expect(to).toHaveBeenLastCalledWith(
      cutoutNode(),
      expect.objectContaining({ x: 12, y: 112, width: 316, height: 416 }),
    );

    await goToStep(2);

    expect(previewNode()).toBeNull();
    expect(to).toHaveBeenLastCalledWith(
      cutoutNode(),
      expect.objectContaining({ x: 32, y: 552, width: 116, height: 52 }),
    );
  });

  it("a Words panel that is not laid out (inactive tab below lg) is centered with the preview", async () => {
    addTarget("words", "section", "Words");

    renderTour();
    await settle();
    await goToStep(3);

    expect(previewNode()?.getAttribute("data-tour-preview")).toBe("words");
  });
});
