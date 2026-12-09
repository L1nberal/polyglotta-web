// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LOCALES, flatten, loadCatalog } from "./helpers";

vi.mock("@/features/analysis/analysis-api", () => ({
  API_URL: "http://localhost:4000",
  postAnalysis: vi.fn(),
}));

vi.mock("@/features/analysis/youtube/youtube-api", () => ({
  fetchTranscript: vi.fn(),
  postSegmentAnalysis: vi.fn(),
}));

import { AnalysisWorkspace } from "@/features/analysis/AnalysisWorkspace";
import { SegmentPicker } from "@/features/analysis/youtube/SegmentPicker";
import { segmentRange } from "@/features/analysis/youtube/timeLabel";
import { fetchTranscript, postSegmentAnalysis } from "@/features/analysis/youtube/youtube-api";
import type { SegmentSummary } from "@/features/analysis/youtube/youtube-api";
import type { SupportedLanguage } from "@/features/analysis/types";

const fetchTranscriptMock = fetchTranscript as unknown as ReturnType<typeof vi.fn>;
const postSegmentMock = postSegmentAnalysis as unknown as ReturnType<typeof vi.fn>;

afterEach(() => {
  cleanup();
  fetchTranscriptMock.mockReset();
  postSegmentMock.mockReset();
});

const SEGMENTS: SegmentSummary[] = [
  {
    index: 0,
    startSec: 0,
    endSec: 105,
    codePoints: 60,
    preview: "We are no strangers to love…",
    text: "We are no strangers to love.\nYou know the rules and so do I.",
  },
  {
    index: 1,
    startSec: 105,
    endSec: 210,
    codePoints: 55,
    preview: "Never gonna give you up…",
    text: "Never gonna give you up.\nNever gonna let you down.",
  },
];

function renderPicker(
  options: {
    locale?: string;
    segments?: SegmentSummary[];
    busy?: boolean;
    targetLanguage?: SupportedLanguage;
    onPick?: (index: number) => void;
  } = {},
) {
  const locale = options.locale ?? "en";

  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <SegmentPicker
        segments={options.segments ?? SEGMENTS}
        targetLanguage={options.targetLanguage ?? "en"}
        pickedIndex={null}
        busy={options.busy ?? false}
        slow={false}
        focusSignal={0}
        focusIndex={null}
        partFocusCount={0}
        onPick={options.onPick ?? (() => {})}
      />
    </NextIntlClientProvider>,
  );
}

function showButton(part: number) {
  const range = segmentRange(SEGMENTS[part]!.startSec, SEGMENTS[part]!.endSec);

  return screen.getByRole("button", { name: `Show text of part ${part + 1}: ${range}` });
}

function hideButton(part: number) {
  const range = segmentRange(SEGMENTS[part]!.startSec, SEGMENTS[part]!.endSec);

  return screen.getByRole("button", { name: `Hide text of part ${part + 1}: ${range}` });
}

describe("Show text on the part picker (G-05-1a)", () => {
  it("starts every part collapsed with a Show text button and no text region", () => {
    const { container } = renderPicker();

    for (const part of [0, 1]) {
      const button = showButton(part);

      expect(button.textContent).toBe("Show text");
      expect(button.getAttribute("aria-expanded")).toBe("false");
    }

    expect(container.querySelector("p[id]")).toBeNull();
  });

  it("reveals the part text with its line breaks kept, then hides it again", () => {
    const { container } = renderPicker();

    fireEvent.click(showButton(0));

    const hide = hideButton(0);
    const regionId = hide.getAttribute("aria-controls");
    const region = container.querySelector(`[id="${regionId}"]`);

    expect(hide.textContent).toBe("Hide text");
    expect(hide.getAttribute("aria-expanded")).toBe("true");
    expect(regionId).toBeTruthy();
    expect(region).not.toBeNull();
    expect(region!.textContent).toBe(SEGMENTS[0]!.text);
    expect(region!.className).toContain("whitespace-pre-line");

    fireEvent.click(hide);

    expect(container.querySelector(`[id="${regionId}"]`)).toBeNull();
    expect(showButton(0).getAttribute("aria-expanded")).toBe("false");
  });

  it("toggles each part independently", () => {
    const { container } = renderPicker();

    fireEvent.click(showButton(0));
    expect(container.querySelectorAll("p[id]")).toHaveLength(1);

    fireEvent.click(showButton(1));
    expect(container.querySelectorAll("p[id]")).toHaveLength(2);

    fireEvent.click(hideButton(0));

    const left = container.querySelectorAll("p[id]");

    expect(left).toHaveLength(1);
    expect(left[0]!.textContent).toBe(SEGMENTS[1]!.text);
    expect(showButton(0).getAttribute("aria-expanded")).toBe("false");
    expect(hideButton(1).getAttribute("aria-expanded")).toBe("true");
  });

  it("never calls onPick, even after several toggles", () => {
    const onPick = vi.fn();

    renderPicker({ onPick });
    fireEvent.click(showButton(0));
    fireEvent.click(hideButton(0));
    fireEvent.click(showButton(1));

    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps every toggle usable while busy, with the analyze buttons disabled", () => {
    const onPick = vi.fn();
    const { container } = renderPicker({ busy: true, onPick });

    for (const part of [0, 1]) {
      const range = segmentRange(SEGMENTS[part]!.startSec, SEGMENTS[part]!.endSec);
      const analyze = screen.getByRole("button", {
        name: `Part ${part + 1}: ${range}`,
      }) as HTMLButtonElement;

      expect(analyze.disabled).toBe(true);
      expect((showButton(part) as HTMLButtonElement).disabled).toBe(false);
    }

    fireEvent.click(showButton(1));

    expect(container.querySelector("p[id]")!.textContent).toBe(SEGMENTS[1]!.text);
    expect((hideButton(1) as HTMLButtonElement).disabled).toBe(false);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("renders a script-tag string literally and adds no script element", () => {
    const hostile = '<script>window.__pwned = true</script> & "quotes"';
    const { container } = renderPicker({
      segments: [{ ...SEGMENTS[0]!, text: hostile }],
    });

    fireEvent.click(showButton(0));

    expect(container.querySelector("p[id]")!.textContent).toBe(hostile);
    expect(container.querySelector("script")).toBeNull();
  });

  for (const locale of LOCALES) {
    it(`names the toggle from the ${locale} catalog`, () => {
      const messages = flatten(loadCatalog(locale));
      const range = segmentRange(SEGMENTS[0]!.startSec, SEGMENTS[0]!.endSec);
      const expectedShow = messages["analysis.youtube.showTextLabel"]!
        .replace("{number}", "1")
        .replace("{range}", range);
      const expectedHide = messages["analysis.youtube.hideTextLabel"]!
        .replace("{number}", "1")
        .replace("{range}", range);

      renderPicker({ locale });

      const toggle = screen.getByRole("button", { name: expectedShow });

      expect(toggle.textContent).toBe(messages["analysis.youtube.showText"]);

      fireEvent.click(toggle);

      const opened = screen.getByRole("button", { name: expectedHide });

      expect(opened.textContent).toBe(messages["analysis.youtube.hideText"]);
    });
  }

  it("reads Show text of part 1 in English, Hiện văn bản của đoạn 1 in vi and 显示文本，第 1 段 in zh", () => {
    const range = segmentRange(SEGMENTS[0]!.startSec, SEGMENTS[0]!.endSec);
    const expected: Record<string, { show: string; hide: string }> = {
      en: {
        show: `Show text of part 1: ${range}`,
        hide: `Hide text of part 1: ${range}`,
      },
      vi: {
        show: `Hiện văn bản của đoạn 1: ${range}`,
        hide: `Ẩn văn bản của đoạn 1: ${range}`,
      },
      zh: {
        show: `显示文本，第 1 段：${range}`,
        hide: `隐藏文本，第 1 段：${range}`,
      },
    };

    for (const [locale, names] of Object.entries(expected)) {
      renderPicker({ locale });

      fireEvent.click(screen.getByRole("button", { name: names.show }));

      expect(screen.getByRole("button", { name: names.hide })).toBeTruthy();
      cleanup();
    }
  });

  for (const locale of LOCALES) {
    it(`keeps the visible words inside the accessible name in ${locale} (WCAG 2.5.3)`, () => {
      renderPicker({ locale });

      const range = segmentRange(SEGMENTS[0]!.startSec, SEGMENTS[0]!.endSec);
      const messages = flatten(loadCatalog(locale));
      const showName = messages["analysis.youtube.showTextLabel"]!
        .replace("{number}", "1")
        .replace("{range}", range);
      const toggle = screen.getByRole("button", { name: showName });

      expect(toggle.textContent).toBeTruthy();
      expect(toggle.getAttribute("aria-label")).toContain(toggle.textContent!);

      fireEvent.click(toggle);

      const hideName = messages["analysis.youtube.hideTextLabel"]!
        .replace("{number}", "1")
        .replace("{range}", range);
      const opened = screen.getByRole("button", { name: hideName });

      expect(opened.textContent).toBeTruthy();
      expect(opened.getAttribute("aria-label")).toContain(opened.textContent!);
    });
  }
});

describe("Show text through the workspace sends no request (D-09)", () => {
  it("opens and closes a part's text without a transcript reload or an analysis call", async () => {
    fetchTranscriptMock.mockResolvedValue({
      ok: true,
      transcript: {
        videoId: "dQw4w9WgXcQ",
        title: null,
        channel: null,
        autoGenerated: false,
        chunkerVersion: 1,
        segments: SEGMENTS,
      },
    });

    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="en" targetName="English" />
      </NextIntlClientProvider>,
    );

    fireEvent.mouseDown(screen.getByRole("tab", { name: "YouTube video" }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.change(screen.getByLabelText("YouTube link"), {
      target: { value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Get transcript" }));
    await screen.findByRole("button", { name: "Part 1: 0:00–1:45" });

    fireEvent.click(showButton(0));

    expect(document.querySelector("p[id]")!.textContent).toBe(SEGMENTS[0]!.text);

    fireEvent.click(hideButton(0));

    expect(document.querySelector("p[id]")).toBeNull();
    expect(postSegmentMock).not.toHaveBeenCalled();
    expect(fetchTranscriptMock).toHaveBeenCalledTimes(1);
  });
});

describe("Part text in the target language (UI-SPEC D6, D7)", () => {
  const RANGE = segmentRange(SEGMENTS[0]!.startSec, SEGMENTS[0]!.endSec);

  function partOne() {
    return screen.getByRole("button", { name: `Part 1: ${RANGE}` });
  }

  function revealedParagraph(container: HTMLElement) {
    return container.querySelector("p[id]") as HTMLElement;
  }

  it("marks the preview and the revealed text as English for an English target", () => {
    const { container } = renderPicker({ targetLanguage: "en" });

    expect(within(partOne()).getByText(SEGMENTS[0]!.preview).getAttribute("lang")).toBe("en");
    expect(within(partOne()).getByText(RANGE).hasAttribute("lang")).toBe(false);

    fireEvent.click(showButton(0));

    const paragraph = revealedParagraph(container);

    expect(paragraph.getAttribute("lang")).toBe("en");
    for (const token of [
      "text-base",
      "leading-6",
      "text-foreground",
      "whitespace-pre-line",
      "break-words",
    ]) {
      expect(paragraph.className.split(/\s+/)).toContain(token);
    }
    expect(paragraph.className.split(/\s+/)).not.toContain("text-sm");
    expect(paragraph.className.split(/\s+/)).not.toContain("leading-7");
  });

  it("marks the preview and the revealed text as Chinese, with the taller line height, for a Chinese target", () => {
    const { container } = renderPicker({ targetLanguage: "zh" });

    expect(within(partOne()).getByText(SEGMENTS[0]!.preview).getAttribute("lang")).toBe("zh");

    fireEvent.click(showButton(0));

    const paragraph = revealedParagraph(container);

    expect(paragraph.getAttribute("lang")).toBe("zh");
    expect(paragraph.className.split(/\s+/)).toContain("text-base");
    expect(paragraph.className.split(/\s+/)).toContain("leading-7");
    expect(paragraph.className.split(/\s+/)).not.toContain("leading-6");
  });

  it("carries the workspace target language down to the picker without a request (D-09)", async () => {
    fetchTranscriptMock.mockResolvedValue({
      ok: true,
      transcript: {
        videoId: "dQw4w9WgXcQ",
        title: null,
        channel: null,
        autoGenerated: false,
        chunkerVersion: 1,
        segments: SEGMENTS,
      },
    });

    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <AnalysisWorkspace targetLanguage="zh" targetName="Chinese" />
      </NextIntlClientProvider>,
    );

    fireEvent.mouseDown(screen.getByRole("tab", { name: "YouTube video" }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.change(screen.getByLabelText("YouTube link"), {
      target: { value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Get transcript" }));
    await screen.findByRole("button", { name: `Part 1: ${RANGE}` });

    expect(within(partOne()).getByText(SEGMENTS[0]!.preview).getAttribute("lang")).toBe("zh");

    fireEvent.click(showButton(0));

    const paragraph = document.querySelector("p[id]") as HTMLElement;

    expect(paragraph.getAttribute("lang")).toBe("zh");
    expect(paragraph.className.split(/\s+/)).toContain("leading-7");
    expect(postSegmentMock).not.toHaveBeenCalled();
    expect(fetchTranscriptMock).toHaveBeenCalledTimes(1);
  });
});

describe("Picker type and spacing scale (UI-SPEC D1, D3, D4)", () => {
  const RANGE = segmentRange(SEGMENTS[0]!.startSec, SEGMENTS[0]!.endSec);

  function classes(element: Element) {
    return element.className.split(/\s+/);
  }

  it("sets the part time range in 600 weight with tabular figures (D1)", () => {
    renderPicker();

    const part = screen.getByRole("button", { name: `Part 1: ${RANGE}` });
    const time = within(part).getByText(RANGE);

    expect(classes(time)).toContain("font-semibold");
    expect(classes(time)).toContain("tabular-nums");
    expect(classes(time)).not.toContain("font-medium");
  });

  it("renders the Show text toggle at the default button size (D3)", () => {
    renderPicker();

    const toggle = showButton(0);

    expect(toggle.getAttribute("data-size")).toBe("default");
    expect(classes(toggle)).not.toContain("text-[0.8rem]");
    expect(classes(toggle)).not.toContain("h-7");
    expect(classes(toggle)).toContain("self-start");
    expect(classes(toggle)).toContain("max-md:min-h-11");
  });

  it("keeps the part button and the section on the 4-multiple scale (D4)", () => {
    renderPicker();

    const part = screen.getByRole("button", { name: `Part 1: ${RANGE}` });
    const section = screen
      .getByRole("heading", { level: 2, name: "Choose a part to analyze" })
      .closest("section")!;

    expect(classes(part)).toContain("px-4");
    expect(classes(part)).toContain("py-2");
    expect(classes(part)).not.toContain("px-3");
    expect(classes(section)).toContain("gap-4");
    expect(classes(section)).not.toContain("gap-3");
  });
});
