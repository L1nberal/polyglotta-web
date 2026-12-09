// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn(), social: vi.fn() },
    sendVerificationEmail: vi.fn(),
    signOut: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import SignInPage from "@/app/[locale]/(auth)/sign-in/page";
import SignUpPage from "@/app/[locale]/(auth)/signup/page";
import { VerificationCard } from "@/features/auth/VerificationCard";
import { LanguageWizard } from "@/features/onboarding/LanguageWizard";

// VerificationCard asks the API for the resend cooldown on entry; never reach
// a real server from jsdom.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ retryAfterSeconds: 0 }), { status: 200 })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const read = (relative: string) => readFileSync(resolve(process.cwd(), relative), "utf8");
const en = flatten(loadCatalog("en"));

function renderEn(element: ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      {element}
    </NextIntlClientProvider>,
  );
}

async function renderPage(Page: typeof SignInPage) {
  const element = await Page({ params: Promise.resolve({ locale: "en" }) });
  return renderEn(element);
}

afterEach(cleanup);

describe.each([
  ["sign-in", SignInPage, 2],
  ["sign-up", SignUpPage, 3],
] as const)("%s inside AuthShell (D-21, D-24)", (_name, Page, fieldCount) => {
  let root: HTMLElement;

  beforeEach(async () => {
    root = (await renderPage(Page)).container;
  });

  it("has one AuthShell main with an aria-hidden mascot and three aria-hidden bubbles with lang", () => {
    expect(root.querySelectorAll("main").length).toBe(1);

    // The left panel takes the 16px card radius from lg (D-35), never the old 24px corner.
    const panel = root.querySelector("main > [aria-hidden='true']")!;
    expect(panel.className).toContain("lg:rounded-2xl");
    expect(panel.className).not.toMatch(/rounded-(3|4)xl/);

    const mascot =root.querySelector('[data-motion="auth-mascot"] svg[data-mascot-mood]');
    expect(mascot?.getAttribute("aria-hidden")).toBe("true");

    const bubbles = root.querySelectorAll('[data-motion="auth-bubble"]');
    expect(bubbles.length).toBe(3);
    for (const bubble of bubbles) {
      expect(bubble.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(bubble.querySelector("[aria-hidden='true']")).not.toBeNull();
      const word = bubble.querySelector("[lang]");
      expect(word?.getAttribute("lang")).toMatch(/^(vi|en|zh)$/);
      expect(word?.textContent?.length).toBeGreaterThan(0);
    }
  });

  it("offers a visible link back to the localized home page, outside the decoration", () => {
    const home = root.querySelector<HTMLAnchorElement>("a[data-auth-home]");
    expect(home?.getAttribute("href")).toBe("/en");
    expect(home?.textContent).toBe("Back to home");
    expect(home?.closest('[aria-hidden="true"]')).toBeNull();
    expect(home?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps the card on max-w-md with a marker under an unchanged title", () => {
    const card = root.querySelector('[data-motion="auth-card"]');
    expect(card?.className).toContain("max-w-md");

    const title = card?.querySelector('[data-slot="card-title"]');
    expect(title?.textContent).toBe(en["auth.title"]);
    const markers = title?.querySelectorAll('svg[aria-hidden="true"]');
    expect(markers?.length).toBe(1);
    expect(title?.className).toContain("text-2xl");
  });

  it("pads the card 24px and keeps the title marker inside the title box (D-28 #3, #4)", () => {
    const card = root.querySelector('[data-motion="auth-card"]')!;
    const cardClasses = card.className.split(/\s+/);
    expect(cardClasses).toContain("[--card-spacing:--spacing(6)]");
    expect(cardClasses).not.toContain("[--card-spacing:--spacing(4)]");

    const header = card.querySelector('[data-slot="card-header"]')!;
    const headerClasses = header.className.split(/\s+/);
    expect(headerClasses).toContain("gap-2");
    expect(headerClasses).not.toContain("gap-1");

    const titleSpan = card.querySelector('[data-slot="card-title"] > span')!;
    const spanClasses = titleSpan.className.split(/\s+/);
    for (const cls of ["relative", "isolate", "inline-block"]) expect(spanClasses).toContain(cls);
    const marker = titleSpan.querySelector('svg[aria-hidden="true"]')!;
    const markerClasses = marker.getAttribute("class")!.split(/\s+/);
    for (const cls of ["absolute", "inset-x-0", "bottom-0", "-z-10", "h-2"]) expect(markerClasses).toContain(cls);
    expect(markerClasses).not.toContain("-bottom-1");
  });

  it("centres the 'or' label between its two rules", () => {
    const divider = [...root.querySelectorAll("div")].find((d) => d.textContent === en["auth.or"])!;
    expect(divider.className).toContain("flex");
    expect(divider.className).toContain("items-center");

    const children = [...divider.children];
    expect(children).toHaveLength(3);
    const [left, label, right] = children as [Element, Element, Element];
    expect(label.tagName).toBe("SPAN");
    expect(label.className.split(/\s+/)).toContain("shrink-0");
    expect(label.textContent).toBe(en["auth.or"]);
    for (const rule of [left, right]) {
      expect(rule.tagName).toBe("SPAN");
      const ruleClasses = rule.className.split(/\s+/);
      for (const cls of ["h-px", "flex-1", "self-center", "bg-border"]) expect(ruleClasses).toContain(cls);
      expect(rule.textContent).toBe("");
    }
  });

  it("marks each field, sizes inputs h-11 and makes the buttons full width", () => {
    expect(root.querySelectorAll('[data-motion="auth-field"]').length).toBe(fieldCount);

    const inputs = root.querySelectorAll("input");
    expect(inputs.length).toBe(fieldCount);
    for (const input of inputs) expect(input.className).toContain("h-11");

    const submit = root.querySelector('button[type="submit"]');
    expect(submit?.className).toContain("w-full");
    const google = [...root.querySelectorAll("button")].find((b) => b.textContent === en["auth.google"]);
    expect(google?.className).toContain("w-full");
  });

  it("has a 14px divider without the small all-caps styling", () => {
    const divider = [...root.querySelectorAll("div")].find((d) => d.textContent === en["auth.or"]);
    expect(divider).toBeTruthy();
    expect(divider?.className).toContain("text-sm");
    expect(divider?.className).toContain("gap-4");
    expect(root.innerHTML).not.toContain("text-xs");
    expect(root.innerHTML).not.toContain("uppercase");
  });

  it("hides nothing at rest and keeps decorations free of fields and links", () => {
    for (const el of root.querySelectorAll("[data-motion]")) {
      expect(el.className, el.outerHTML.slice(0, 60)).not.toMatch(/opacity-0|invisible/);
      expect(el.getAttribute("style")).toBeNull();
    }

    expect(root.querySelectorAll('[aria-hidden="true"] :is(input, button, a, textarea, select)').length).toBe(0);
  });
});

describe("VerificationCard (D-21)", () => {
  it("shows one aria-hidden think mascot and keeps its status lines and resend", () => {
    const { container } = renderEn(<VerificationCard email="learner@example.com" locale="en" />);

    const card = container.querySelector('[data-motion="verify-card"]');
    expect(card).not.toBeNull();
    expect(card!.className.split(/\s+/)).toContain("[--card-spacing:--spacing(6)]");
    expect(card!.className).toContain("max-w-md");
    const mascots = container.querySelectorAll('[data-motion="verify-mascot"] svg[data-mascot-mood="think"]');
    expect(mascots.length).toBe(1);
    expect(mascots[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(container.textContent).toContain("learner@example.com");
    expect(container.textContent).toContain(en["auth.verification.resend"]);
  });
});

describe("LanguageWizard (D-21, D-24)", () => {
  it("renders the refreshed first step", () => {
    const { container } = renderEn(<LanguageWizard />);
    const root = container.querySelector('[data-motion="wizard"]');

    expect(root?.getAttribute("data-step")).toBe("1");

    const pills = container.querySelectorAll('[data-motion="progress-pill"]');
    expect(pills.length).toBe(2);
    expect([...pills].filter((pill) => pill.className.includes("bg-primary")).length).toBe(1);
    expect(pills[0]?.className).toContain("bg-primary");
    // The pills are bars, not circles (G-06-3.2).
    for (const pill of pills) {
      expect(pill.className).toContain("rounded-sm");
      expect(pill.className).not.toContain("rounded-full");
    }

    const choices =container.querySelectorAll('[data-motion="wizard-choice"]');
    expect(choices.length).toBe(3);
    expect(choices[0]?.parentElement?.className).toContain("gap-4");
    const tints = ["bg-sun-tint", "bg-teal-tint", "bg-violet-tint"];
    choices.forEach((choice, index) => {
      expect(choice.className).toContain("rounded-2xl");
      expect(choice.className).not.toContain("rounded-3xl");
      expect(choice.className).toContain("p-6");
      expect(choice.querySelectorAll('[class*="-tint"]').length).toBe(1);
      expect(choice.querySelector(`.${tints[index]}`)).not.toBeNull();
    });
  });

  it("selects with a ring and a check, advances to step 2 and offers a link-style Back", () => {
    const { container } = renderEn(<LanguageWizard />);
    const choices = () => container.querySelectorAll<HTMLButtonElement>('[data-motion="wizard-choice"]');

    fireEvent.click(choices()[1]!);

    expect(container.querySelector('[data-motion="wizard"]')?.getAttribute("data-step")).toBe("2");
    const selected = choices()[1]!;
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    expect(selected.className).toContain("ring-primary");
    expect(selected.className).toContain("border-primary");
    expect(selected.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(choices()[0]?.getAttribute("aria-pressed")).toBe("false");

    const pills = container.querySelectorAll('[data-motion="progress-pill"]');
    expect(pills[1]?.className).toContain("bg-primary");
    expect(pills[0]?.className).not.toContain("bg-primary");

    const back = [...container.querySelectorAll("button")].find((b) => b.textContent === en["onboarding.back"]);
    expect(back?.getAttribute("data-variant")).toBe("link");

    fireEvent.click(back!);
    expect(container.querySelector('[data-motion="wizard"]')?.getAttribute("data-step")).toBe("1");
  });

  it("shows the same-language error in text-destructive", () => {
    const { container } = renderEn(<LanguageWizard />);
    const choices = () => container.querySelectorAll<HTMLButtonElement>('[data-motion="wizard-choice"]');

    fireEvent.click(choices()[0]!);
    fireEvent.click(choices()[0]!);

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe(en["onboarding.errors.sameLanguage"]);
    expect(alert?.className).toContain("text-destructive");
  });

  it("uses no raw palette, small or all-caps class in its source", () => {
    const source = read("src/features/onboarding/LanguageWizard.tsx");

    expect(source).not.toMatch(/neutral-|red-\d|text-xs|uppercase/);
  });
});
