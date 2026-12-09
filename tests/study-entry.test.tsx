// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

vi.mock("@/features/study/study-api", () => ({
  browserTimeZone: vi.fn(() => "Asia/Ho_Chi_Minh"),
  fetchDueCounts: vi.fn(),
}));

import { browserTimeZone, fetchDueCounts } from "@/features/study/study-api";
import { DueCount, DueCountsProvider, useDueCounts } from "@/features/study/DueCounts";
import { StudyButton } from "@/features/study/StudyButton";

const fetchMock = fetchDueCounts as unknown as ReturnType<typeof vi.fn>;
const zoneMock = browserTimeZone as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  zoneMock.mockReturnValue("Asia/Ho_Chi_Minh");
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

function wrap(element: React.ReactElement) {
  return (
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>
  );
}

function Lines() {
  return (
    <DueCountsProvider>
      <DueCount collectionId={A} />
      <DueCount collectionId={B} />
      <DueCount collectionId={C} />
    </DueCountsProvider>
  );
}

function RefreshButton() {
  const { refresh } = useDueCounts();

  return (
    <button type="button" onClick={refresh}>
      reload
    </button>
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });

  return { promise, resolve };
}

function skeletons(container: HTMLElement) {
  return container.querySelectorAll("span[aria-hidden='true'].animate-pulse");
}

describe("due counts (D-14, D-18)", () => {
  it("issues one request for all lines, with the browser time zone", async () => {
    fetchMock.mockResolvedValue({ ok: true, counts: { [A]: 3, [B]: 0, [C]: 1 } });

    render(wrap(<Lines />));

    await waitFor(() => expect(screen.getByText("3 cards due")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("Asia/Ho_Chi_Minh");
  });

  it("shows one aria-hidden skeleton per line while the request is pending", async () => {
    const pending = deferred<{ ok: true; counts: Record<string, number> }>();
    fetchMock.mockReturnValue(pending.promise);

    const { container } = render(wrap(<Lines />));

    expect(skeletons(container)).toHaveLength(3);
    expect(container.querySelectorAll("div.min-h-5")).toHaveLength(3);
    expect(container.textContent).toBe("");

    await act(async () => {
      pending.resolve({ ok: true, counts: { [A]: 3, [B]: 0, [C]: 1 } });
    });

    expect(skeletons(container)).toHaveLength(0);
  });

  it("renders the count in semibold foreground and zero as muted Nothing due", async () => {
    fetchMock.mockResolvedValue({ ok: true, counts: { [A]: 3, [B]: 0, [C]: 1 } });

    render(wrap(<Lines />));

    const some = await screen.findByText("3 cards due");
    const none = screen.getByText("Nothing due");
    const one = screen.getByText("1 card due");

    expect(some.className).toContain("font-semibold");
    expect(some.className).toContain("text-foreground");
    expect(one.className).toContain("font-semibold");
    expect(none.className).toContain("text-muted-foreground");
    expect(none.className).not.toContain("font-semibold");
  });

  it("omits the line silently when the request fails and keeps the reserved height", async () => {
    fetchMock.mockResolvedValue({ ok: false, code: "NETWORK_ERROR" });

    const { container } = render(wrap(<Lines />));

    await waitFor(() => expect(skeletons(container)).toHaveLength(0));
    expect(container.textContent).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelectorAll("div.min-h-5")).toHaveLength(3);
  });

  it("omits the line without any request when the browser reports no time zone", async () => {
    zoneMock.mockReturnValue(null);

    const { container } = render(wrap(<Lines />));

    await waitFor(() => expect(skeletons(container)).toHaveLength(0));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("omits the line for a collection missing from the answer", async () => {
    fetchMock.mockResolvedValue({ ok: true, counts: { [A]: 2 } });

    const { container } = render(wrap(<Lines />));

    await screen.findByText("2 cards due");
    expect(container.textContent).toBe("2 cards due");
  });

  it("refresh() refetches and keeps the previous numbers on screen until the answer arrives", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, counts: { [A]: 3 } });

    render(
      wrap(
        <DueCountsProvider>
          <RefreshButton />
          <DueCount collectionId={A} />
        </DueCountsProvider>,
      ),
    );

    await screen.findByText("3 cards due");

    const pending = deferred<{ ok: true; counts: Record<string, number> }>();
    fetchMock.mockReturnValueOnce(pending.promise);

    fireEvent.click(screen.getByRole("button", { name: "reload" }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("3 cards due")).toBeTruthy();

    await act(async () => {
      pending.resolve({ ok: true, counts: { [A]: 1 } });
    });

    expect(screen.getByText("1 card due")).toBeTruthy();
  });

  it("keeps the previous numbers when a refresh fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, counts: { [A]: 3 } });

    render(
      wrap(
        <DueCountsProvider>
          <RefreshButton />
          <DueCount collectionId={A} />
        </DueCountsProvider>,
      ),
    );

    await screen.findByText("3 cards due");

    fetchMock.mockResolvedValueOnce({ ok: false, code: "NETWORK_ERROR" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "reload" }));
    });

    expect(screen.getByText("3 cards due")).toBeTruthy();
  });

  it("is a safe no-op outside a provider: no request, no line, refresh does nothing", () => {
    function Probe() {
      const { status, counts } = useDueCounts();

      return (
        <>
          <p data-testid="probe">{`${status}:${Object.keys(counts).length}`}</p>
          <RefreshButton />
          <DueCount collectionId={A} />
        </>
      );
    }

    const { container } = render(wrap(<Probe />));

    expect(screen.getByTestId("probe").textContent).toBe("error:0");

    fireEvent.click(screen.getByRole("button", { name: "reload" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector("div.min-h-5")?.textContent).toBe("");
  });
});

describe("StudyButton (D-18)", () => {
  it("renders a link to the study route named after the collection", () => {
    render(
      wrap(
        <StudyButton
          href="/en/collections/c1/study"
          label={en["study.button"]!}
          accessibleName="Study Travel"
        />,
      ),
    );

    const link = screen.getByRole("link", { name: "Study Travel" });

    expect(link.getAttribute("href")).toBe("/en/collections/c1/study");
    expect(link.textContent).toBe("Study");
    expect(link.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
