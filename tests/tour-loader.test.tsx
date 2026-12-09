// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let search = "";
const replaceSpy = vi.fn();
const fetchSpy = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  usePathname: () => "/en/analyze",
  useRouter: () => ({ replace: replaceSpy }),
}));
vi.mock("next/dynamic", () => ({
  default: () =>
    function TourStub(props: { mode: string; onClose: () => void }) {
      return (
        <div data-testid="tour" data-mode={props.mode}>
          <button type="button" data-testid="close-tour" onClick={props.onClose}>
            close
          </button>
        </div>
      );
    },
}));

const { TourLoader, resetTourLoaderForTests } = await import("@/features/tour/TourLoader");
const { TourProvider, useTourReplay } = await import("@/features/tour/TourProvider");

function setScreen(html: string) {
  document.body.innerHTML = `<main>${html}</main>`;
}

const IDLE = `<div data-tour="input"><textarea></textarea><button type="submit" data-tour="scan">Scan</button></div>`;

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  search = "";
  replaceSpy.mockReset();
  fetchSpy.mockReset();
  vi.stubGlobal("fetch", fetchSpy);
  vi.useFakeTimers();
  resetTourLoaderForTests();
  setScreen(IDLE);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("TourLoader start rules (D-17)", () => {
  it("starts a first-run tour only after 600 ms on the idle screen", async () => {
    render(<TourLoader autoStart />);

    await advance(599);
    expect(screen.queryByTestId("tour")).toBeNull();

    await advance(1);
    expect(screen.getByTestId("tour").getAttribute("data-mode")).toBe("first-run");
  });

  it("never starts after the learner typed before the timer fired", async () => {
    render(<TourLoader autoStart />);

    fireEvent.input(document.querySelector("textarea")!, { target: { value: "hello" } });
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("never starts after the learner pressed the scan button first", async () => {
    render(<TourLoader autoStart />);

    fireEvent.click(document.querySelector('[data-tour="scan"]')!);
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("does not start while an element is aria-busy, and does not retry", async () => {
    setScreen(`${IDLE}<form aria-busy="true"></form>`);
    render(<TourLoader autoStart />);

    await advance(600);
    expect(screen.queryByTestId("tour")).toBeNull();

    document.querySelector("form")!.setAttribute("aria-busy", "false");
    await advance(5000);
    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("a persistent role=status notice without aria-busy does not block the tour", async () => {
    setScreen(`${IDLE}<p role="status">2 words selected</p>`);
    render(<TourLoader autoStart />);

    await advance(600);

    expect(screen.getByTestId("tour")).toBeTruthy();
  });

  it("does not start without the idle input (result view)", async () => {
    setScreen(`<h1>Results</h1>`);
    render(<TourLoader autoStart />);

    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("does not start when the server said it was seen", async () => {
    render(<TourLoader autoStart={false} />);

    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("does not start a second time in the same page load (soft navigation)", async () => {
    const first = render(<TourLoader autoStart />);
    await advance(600);
    expect(screen.getByTestId("tour")).toBeTruthy();

    first.unmount();
    render(<TourLoader autoStart />);
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });
});

describe("TourLoader replay entry through ?tour=1 (D-19)", () => {
  it("opens one replay-mode tour, removes the query and never calls the API, even after close", async () => {
    search = "tour=1";
    render(<TourLoader autoStart={false} />);
    await advance(0);

    expect(screen.getAllByTestId("tour")).toHaveLength(1);
    expect(screen.getByTestId("tour").getAttribute("data-mode")).toBe("replay");
    expect(replaceSpy).toHaveBeenCalledTimes(1);
    expect(replaceSpy).toHaveBeenCalledWith("/en/analyze", { scroll: false });

    await act(async () => {
      fireEvent.click(screen.getByTestId("close-tour"));
    });
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not stack the first-run tour on top of a replay", async () => {
    search = "tour=1";
    render(<TourLoader autoStart />);
    await advance(0);

    await act(async () => {
      fireEvent.click(screen.getByTestId("close-tour"));
    });
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it.each(["tour=2", "tour=javascript:x", "tour=", "tour=11", "other=1"])(
    "ignores %s: no tour and no URL rewrite",
    async (value) => {
      search = value;
      render(<TourLoader autoStart={false} />);
      await advance(5000);

      expect(screen.queryByTestId("tour")).toBeNull();
      expect(replaceSpy).not.toHaveBeenCalled();
    },
  );

  it("opens exactly one tour when a provider replay is pending and ?tour=1 is present", async () => {
    search = "tour=1";

    function Harness() {
      const { requestReplay } = useTourReplay();
      const [onAnalyze, setOnAnalyze] = useState(false);
      return (
        <>
          <button type="button" onClick={() => requestReplay(null)}>
            ask
          </button>
          <button type="button" onClick={() => setOnAnalyze(true)}>
            go
          </button>
          {onAnalyze ? <TourLoader autoStart={false} /> : null}
        </>
      );
    }

    render(
      <TourProvider>
        <Harness />
      </TourProvider>,
    );
    fireEvent.click(screen.getByText("ask"));
    await act(async () => {
      fireEvent.click(screen.getByText("go"));
    });
    await advance(0);

    expect(screen.getAllByTestId("tour")).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByTestId("close-tour"));
    });
    await advance(5000);

    expect(screen.queryByTestId("tour")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
