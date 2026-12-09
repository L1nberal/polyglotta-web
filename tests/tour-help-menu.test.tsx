// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMotionStubs } from "./helpers-motion";

installMotionStubs();

let pathname = "/en/analyze";
const replaceSpy = vi.fn();
const tourProps: Array<{ mode: string; returnFocusTo?: HTMLElement | null }> = [];

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: replaceSpy }),
}));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
      createElement("a", { href, ...rest }, children as never),
  };
});
vi.mock("next/dynamic", () => ({
  default: () =>
    function TourStub(props: { mode: string; returnFocusTo?: HTMLElement | null }) {
      tourProps.push({ mode: props.mode, returnFocusTo: props.returnFocusTo });
      return <div data-testid="tour" data-mode={props.mode} />;
    },
}));
vi.mock("@/features/auth/LogoutButton", () => ({
  LogoutButton: ({ label }: { label: string }) => (
    <button type="button" data-testid="logout">
      {label}
    </button>
  ),
}));

const { TourProvider } = await import("@/features/tour/TourProvider");
const { TourHelpMenu } = await import("@/features/tour/TourHelpMenu");
const { TourLoader, resetTourLoaderForTests } = await import("@/features/tour/TourLoader");
const { AppHeader } = await import("@/features/shell/AppHeader");

const src = (relative: string) => readFileSync(resolve(process.cwd(), "src", relative), "utf8");
const fetchSpy = vi.fn();

beforeEach(() => {
  pathname = "/en/analyze";
  tourProps.length = 0;
  replaceSpy.mockReset();
  fetchSpy.mockReset();
  vi.stubGlobal("fetch", fetchSpy);
  resetTourLoaderForTests();
  document.body.innerHTML = "";
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderMenu() {
  return render(
    <TourProvider>
      <TourHelpMenu locale="en" helpLabel="Help" showTourLabel="Show tour" />
      <TourLoader autoStart={false} />
    </TourProvider>,
  );
}

async function openMenu() {
  const trigger = screen.getByRole("button", { name: "Help" });
  await act(async () => {
    fireEvent.keyDown(trigger, { key: "Enter" });
  });
  return trigger;
}

describe("(app) layout wiring (D-19)", () => {
  it("encloses header, nav and page in one TourProvider and passes the help labels", () => {
    const layout = src("app/[locale]/(app)/layout.tsx");

    expect(layout.indexOf("<TourProvider")).toBeGreaterThan(-1);
    expect(layout.indexOf("<TourProvider")).toBeLessThan(layout.indexOf("<AppHeader"));
    expect(layout.indexOf("</TourProvider>")).toBeGreaterThan(layout.indexOf("{children}"));
    expect(layout).toContain('helpLabel={t("help")}');
    expect(layout).toContain('showTourLabel={t("showTour")}');
  });

  it("TourHelpMenu and TourProvider import only usePathname from next/navigation", () => {
    for (const file of ["features/tour/TourHelpMenu.tsx", "features/tour/TourProvider.tsx"]) {
      const source = src(file);
      expect(source, file).not.toMatch(/useRouter|useSearchParams/);
      const imports = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"next\/navigation"/g)];
      for (const match of imports) expect(match[1]!.trim(), file).toBe("usePathname");
    }
  });
});

describe("AppHeader help menu (D-19)", () => {
  it("renders no Help control without the help labels (onboarding case)", () => {
    const html = renderToStaticMarkup(
      <AppHeader locale="en" brand="Polyglot" logoutLabel="Log out" />,
    );

    expect(html).not.toContain('aria-label="Help"');
    expect(html).toContain("Log out");
  });

  it("places the Help trigger before the logout control when the labels are passed", () => {
    const html = renderToStaticMarkup(
      <AppHeader
        locale="en"
        brand="Polyglot"
        logoutLabel="Log out"
        helpLabel="Help"
        showTourLabel="Show tour"
      />,
    );

    const help = html.indexOf('aria-label="Help"');
    expect(help).toBeGreaterThan(-1);
    expect(help).toBeLessThan(html.indexOf('data-testid="logout"'));
  });
});

describe("Show tour on Analyze", () => {
  it("opens a replay-mode tour at once, returns focus to the trigger and never calls the API", async () => {
    renderMenu();
    const trigger = await openMenu();

    await act(async () => {
      fireEvent.click(await screen.findByRole("menuitem", { name: "Show tour" }));
    });

    expect(screen.getByTestId("tour").getAttribute("data-mode")).toBe("replay");
    expect(tourProps.at(-1)?.returnFocusTo).toBe(trigger);
    expect(screen.queryByRole("menuitem", { name: "Show tour" })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(replaceSpy).not.toHaveBeenCalled();
  });
});

describe("Show tour on another app page", () => {
  it("is a link to the Analyze page with the tour flag and does not open the tour itself", async () => {
    pathname = "/en/collections";
    renderMenu();
    await openMenu();

    const item = await screen.findByRole("menuitem", { name: "Show tour" });

    expect(item.getAttribute("href")).toBe("/en/analyze?tour=1");
  });
});
