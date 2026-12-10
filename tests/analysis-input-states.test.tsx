// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";
import { analysisErrorKey } from "@/features/analysis/analysis-errors";
import { ScanOverlay } from "@/features/analysis/ScanOverlay";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
}));

import { postAnalysis } from "@/features/analysis/analysis-api";
import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";

const postAnalysisMock = postAnalysis as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));
const vi18n = flatten(loadCatalog("vi"));

const VALID = "The farmers produce fresh food every day.";

function renderWorkspace(locale = "en", targetName = "English", targetLanguage: "vi" | "en" | "zh" = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <AnalysisWorkspace targetLanguage={targetLanguage} targetName={targetName} />
    </NextIntlClientProvider>,
  );
}

function textareaOf(label = "Passage in English") {
  return screen.getByLabelText(label) as HTMLTextAreaElement;
}

function type(value: string, label = "Passage in English") {
  fireEvent.change(textareaOf(label), { target: { value } });
}

function scanButton(name = en["analysis.scan"]!) {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

beforeEach(() => {
  postAnalysisMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("analysisErrorKey (D-07, T-02-15)", () => {
  it("maps every API code to one catalog key", () => {
    expect(analysisErrorKey("ANALYSIS_TEXT_TOO_SHORT")).toEqual({ key: "errors.tooShort" });
    expect(analysisErrorKey("ANALYSIS_TEXT_TOO_LONG")).toEqual({ key: "errors.tooLong" });
    expect(analysisErrorKey("ANALYSIS_LANGUAGE_MISMATCH", "zh")).toEqual({
      key: "errors.mismatch",
      detected: "zh",
    });
    expect(analysisErrorKey("ANALYSIS_LANGUAGE_MISMATCH", "other")).toEqual({
      key: "errors.mismatchOther",
    });
    expect(analysisErrorKey("ANALYSIS_LANGUAGE_MISMATCH")).toEqual({ key: "errors.mismatchOther" });
    expect(analysisErrorKey("ANALYSIS_AI_UNAVAILABLE")).toEqual({ key: "errors.unavailable" });
    expect(analysisErrorKey("NETWORK_ERROR")).toEqual({ key: "errors.unavailable" });
    expect(analysisErrorKey("ANALYSIS_AI_INVALID_OUTPUT")).toEqual({ key: "errors.invalidOutput" });
    expect(analysisErrorKey("ANALYSIS_RATE_LIMITED")).toEqual({ key: "errors.rateLimited" });
  });

  it("falls back to the generic message for unknown or missing codes", () => {
    expect(analysisErrorKey("SOMETHING_NEW")).toEqual({ key: "errors.generic" });
    expect(analysisErrorKey(null)).toEqual({ key: "errors.generic" });
  });
});

describe("input validation (UI E1 partial, long-text, SCAN-03 encoding)", () => {
  it("shows tooShort for 19 code points without a request and keeps the text", () => {
    renderWorkspace();
    // Astral characters: 19 code points but 38 UTF-16 units.
    const nineteen = "😀".repeat(19);
    type(nineteen);

    fireEvent.click(scanButton());

    expect(postAnalysisMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(en["analysis.errors.tooShort"]);
    expect(textareaOf().value).toBe(nineteen);
  });

  it("accepts exactly 20 code points", () => {
    postAnalysisMock.mockReturnValue(new Promise(() => {}));
    renderWorkspace();
    type("😀".repeat(20));

    fireEvent.click(scanButton());

    expect(postAnalysisMock).toHaveBeenCalledTimes(1);
  });

  it("turns the counter destructive above 1,000 and refuses to send, with no maxLength", () => {
    renderWorkspace();
    const long = "a".repeat(1001);
    type(long);

    const counter = screen.getByText("1001 / 1,000 characters");
    expect(counter.className).toContain("text-destructive");
    expect(textareaOf().hasAttribute("maxlength")).toBe(false);
    expect(textareaOf().value).toHaveLength(1001);

    fireEvent.click(scanButton());

    expect(postAnalysisMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "This passage is over 1,000 characters. Shorten it and scan again.",
    );
    expect(textareaOf().value).toBe(long);
  });

  it("caps a Chinese target at 500 code points", () => {
    renderWorkspace("en", "Chinese", "zh");
    const textarea = screen.getByLabelText("Passage in Chinese") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "学".repeat(501) } });

    const counter = screen.getByText("501 / 500 characters");
    expect(counter.className).toContain("text-destructive");

    fireEvent.click(scanButton());

    expect(postAnalysisMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "This passage is over 500 characters. Shorten it and scan again.",
    );
  });

  it("keeps a Chinese counter neutral at exactly 500 code points", () => {
    renderWorkspace("en", "Chinese", "zh");
    const textarea = screen.getByLabelText("Passage in Chinese") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "学".repeat(500) } });

    expect(screen.getByText("500 / 500 characters").className).not.toContain("text-destructive");
  });

  it("formats the limit for the learner's locale", () => {
    renderWorkspace("vi", "Tiếng Anh", "en");

    expect(screen.getByText("0 / 1.000 ký tự")).toBeTruthy();
  });

  it("keeps the counter neutral at exactly 1,000 code points and counts astral characters once", () => {
    postAnalysisMock.mockReturnValue(new Promise(() => {}));
    renderWorkspace();
    type("😀".repeat(1000));

    const counter = screen.getByText("1000 / 1,000 characters");
    expect(counter.className).not.toContain("text-destructive");

    fireEvent.click(scanButton());
    expect(postAnalysisMock).toHaveBeenCalledTimes(1);
  });

  it("gives the textarea a bounded height that scrolls inside itself and wraps long tokens", () => {
    renderWorkspace();
    const classes = textareaOf().className;

    expect(classes).toContain("min-h-64");
    expect(classes).toContain("max-h-[60vh]");
    expect(classes).toContain("overflow-y-auto");
    expect(classes).toContain("break-words");
  });
});

describe("localized API errors (D-07, SCAN-02)", () => {
  it("names the detected language and the target in the UI locale (en)", async () => {
    postAnalysisMock.mockResolvedValue({
      ok: false,
      code: "ANALYSIS_LANGUAGE_MISMATCH",
      detected: "zh",
    });
    renderWorkspace();
    type(VALID);
    fireEvent.click(scanButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "This looks like Chinese, but your target language is English. Paste a passage in English to continue.",
    );
  });

  it("uses the vi catalog and vi language names", async () => {
    postAnalysisMock.mockResolvedValue({
      ok: false,
      code: "ANALYSIS_LANGUAGE_MISMATCH",
      detected: "zh",
    });
    renderWorkspace("vi", "Tiếng Anh");
    type(VALID, "Đoạn văn bằng Tiếng Anh");
    fireEvent.click(screen.getByRole("button", { name: vi18n["analysis.scan"]! }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Tiếng Trung");
    expect(alert.textContent).toContain("Tiếng Anh");
    expect(alert.textContent).toBe(
      vi18n["analysis.errors.mismatch"]!.replace("{detected}", "Tiếng Trung").replaceAll(
        "{target}",
        "Tiếng Anh",
      ),
    );
  });

  it("uses mismatchOther when the detected language is other", async () => {
    postAnalysisMock.mockResolvedValue({
      ok: false,
      code: "ANALYSIS_LANGUAGE_MISMATCH",
      detected: "other",
    });
    renderWorkspace();
    type(VALID);
    fireEvent.click(scanButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "This doesn't look like English. Paste a passage in English to continue.",
    );
  });

  it.each([
    ["ANALYSIS_AI_UNAVAILABLE", "analysis.errors.unavailable"],
    ["NETWORK_ERROR", "analysis.errors.unavailable"],
    ["ANALYSIS_AI_INVALID_OUTPUT", "analysis.errors.invalidOutput"],
    ["ANALYSIS_RATE_LIMITED", "analysis.errors.rateLimited"],
    ["SOMETHING_UNKNOWN", "analysis.errors.generic"],
  ])("maps %s to %s, keeps the text, wires aria and holds focus", async (code, key) => {
    postAnalysisMock.mockResolvedValue({ ok: false, code });
    renderWorkspace();
    type(VALID);
    fireEvent.click(scanButton());

    const alert = await screen.findByRole("alert");
    const textarea = textareaOf();

    expect(alert.textContent).toBe(en[key]);
    expect(textarea.value).toBe(VALID);
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(textarea.getAttribute("aria-describedby")).toBe(alert.id);
    expect(document.activeElement).toBe(textarea);
  });

  it("never shows raw server text", async () => {
    postAnalysisMock.mockResolvedValue({ ok: false, code: "provider said: sk-secret exploded" });
    renderWorkspace();
    type(VALID);
    fireEvent.click(scanButton());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["analysis.errors.generic"]);
    expect(document.body.textContent).not.toContain("sk-secret");
  });

  it("does not flag the textarea invalid when nothing failed", () => {
    renderWorkspace();

    expect(textareaOf().getAttribute("aria-invalid")).not.toBe("true");
    expect(textareaOf().hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("processing state (SCAN-03, D-10, UI E1/E2 loading and error)", () => {
  it("locks the input, shows the overlay and status, then slows copy after 8 seconds", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    postAnalysisMock.mockReturnValue(new Promise(() => {}));
    renderWorkspace();
    type(VALID);

    fireEvent.click(scanButton());

    const textarea = textareaOf();
    expect(textarea.readOnly).toBe(true);
    expect(textarea.getAttribute("aria-busy")).toBe("true");

    const button = scanButton(en["analysis.scanning"]!);
    expect(button.disabled).toBe(true);

    expect(document.querySelector("[data-slot='scan-overlay']")).not.toBeNull();
    expect(screen.getByRole("status").textContent).toBe(en["analysis.statusScanning"]);

    await act(async () => {
      vi.advanceTimersByTime(7_999);
    });
    expect(screen.getByRole("status").textContent).toBe(en["analysis.statusScanning"]);

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("status").textContent).toBe(en["analysis.statusSlow"]);
  });

  it("removes the overlay and re-enables everything on failure", async () => {
    let finish: (value: unknown) => void = () => {};
    postAnalysisMock.mockReturnValue(
      new Promise((resolvePromise) => {
        finish = resolvePromise;
      }),
    );
    renderWorkspace();
    type(VALID);
    fireEvent.click(scanButton());
    expect(document.querySelector("[data-slot='scan-overlay']")).not.toBeNull();

    await act(async () => {
      finish({ ok: false, code: "ANALYSIS_AI_UNAVAILABLE" });
    });

    expect(document.querySelector("[data-slot='scan-overlay']")).toBeNull();
    expect(textareaOf().readOnly).toBe(false);
    expect(textareaOf().getAttribute("aria-busy")).not.toBe("true");
    expect(scanButton().disabled).toBe(false);
    expect(screen.queryByText(en["analysis.statusScanning"]!)).toBeNull();
  });

  it("does not render the overlay or status while idle", () => {
    renderWorkspace();

    expect(document.querySelector("[data-slot='scan-overlay']")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("ScanOverlay markup (D-10 reduced motion)", () => {
  it("is decorative, inert, moves only under motion-safe and falls back to a static bar", () => {
    const { container } = render(<ScanOverlay />);
    const overlay = container.querySelector<HTMLElement>("[data-slot='scan-overlay']")!;

    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.className).toContain("pointer-events-none");
    expect(overlay.innerHTML).toContain("motion-safe:animate-scan-sweep");
    expect(overlay.innerHTML).toContain("motion-reduce:");
    expect(overlay.innerHTML).toContain("bg-primary/20");
    expect(overlay.innerHTML).toContain("bg-primary");
  });

  it("defines the keyframes and the animation token in globals.css", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

    expect(css).toContain("@keyframes scan-sweep");
    expect(css).toContain("--animate-scan-sweep: scan-sweep 1.6s linear infinite");
  });
});

describe("keyboard submit", () => {
  it.each([
    ["Ctrl+Enter", { key: "Enter", ctrlKey: true }],
    ["Meta+Enter", { key: "Enter", metaKey: true }],
  ])("%s submits", (_label, init) => {
    postAnalysisMock.mockReturnValue(new Promise(() => {}));
    renderWorkspace();
    type(VALID);

    fireEvent.keyDown(textareaOf(), init);

    expect(postAnalysisMock).toHaveBeenCalledTimes(1);
    expect(postAnalysisMock.mock.calls[0]).toEqual([VALID]);
  });

  it("does not submit on Enter alone", () => {
    renderWorkspace();
    type(VALID);

    fireEvent.keyDown(textareaOf(), { key: "Enter" });

    expect(postAnalysisMock).not.toHaveBeenCalled();
  });

  it("does not submit with Ctrl+Enter while the text is blank", () => {
    renderWorkspace();
    type("   ");

    fireEvent.keyDown(textareaOf(), { key: "Enter", ctrlKey: true });

    expect(postAnalysisMock).not.toHaveBeenCalled();
  });
});
