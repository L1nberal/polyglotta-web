// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { FooterLanguageLinks } from "@/features/public/FooterLanguageLinks";
import { LanguageSwitcher, nextLocale } from "@/features/public/LanguageSwitcher";
import type { Locale } from "@/i18n/routing";
import {
  chooseOption,
  installSelectPolyfills,
  openSelect,
  optionLabels,
  selectedLabel,
} from "./helpers-select";

const nav = vi.hoisted(() => ({ pathname: "/privacy", replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: nav.replace }),
}));

const options: { locale: Locale; name: string }[] = [
  { locale: "vi", name: "Tiếng Việt" },
  { locale: "en", name: "English" },
  { locale: "zh", name: "中文" },
];

/** The first opening tag in the markup that carries the given attribute. */
function tagWith(html: string, attribute: string): string {
  const escaped = attribute.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`<[^>]*${escaped}[^>]*>`).exec(html)?.[0] ?? "";
}

function classTokens(tag: string): string[] {
  return (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(/\s+/).filter(Boolean);
}

beforeAll(() => {
  installSelectPolyfills();
});

beforeEach(() => {
  nav.pathname = "/privacy";
  nav.replace.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("LanguageSwitcher", () => {
  it("shows the current autonym and lists vi, en, zh in routing order, each with its own lang", () => {
    render(<LanguageSwitcher label="Language" current="en" options={options} />);

    const trigger = screen.getByRole("combobox", { name: "Language" });
    expect(selectedLabel(trigger)).toBe("English");
    expect(optionLabels(trigger)).toEqual(["Tiếng Việt", "English", "中文"]);

    openSelect(trigger);
    const rendered = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(rendered.map((option) => option.querySelector("span[lang]")?.getAttribute("lang"))).toEqual([
      "vi",
      "en",
      "zh",
    ]);
    expect(rendered.map((option) => option.querySelector("span[lang]")?.textContent)).toEqual([
      "Tiếng Việt",
      "English",
      "中文",
    ]);
    expect(rendered.find((option) => option.getAttribute("data-state") === "checked")?.textContent).toBe(
      "English",
    );
  });

  it("navigates to the same path in the chosen locale", () => {
    render(<LanguageSwitcher label="Language" current="en" options={options} />);

    chooseOption(screen.getByRole("combobox", { name: "Language" }), "Tiếng Việt");

    expect(nav.replace).toHaveBeenCalledTimes(1);
    expect(nav.replace).toHaveBeenCalledWith("/privacy", { locale: "vi" });
  });

  it("server-renders the trigger with its label and the current autonym", () => {
    const html = renderToStaticMarkup(
      <LanguageSwitcher label="Language" current="en" options={options} />,
    );

    expect(html).toContain('data-slot="select-trigger"');
    expect(html).toContain('aria-label="Language"');
    expect(html).toContain('<span lang="en">English</span>');
  });

  it.each(options)("the header value slot is never truncated ($locale)", ({ locale, name }) => {
    const html = renderToStaticMarkup(
      <LanguageSwitcher label="Language" current={locale} options={options} />,
    );

    const value = tagWith(html, 'data-slot="select-value"');
    expect(classTokens(value)).not.toContain("truncate");
    expect(classTokens(value)).toContain("text-clip");
    const slot = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelector('[data-slot="select-value"]');
    expect(slot?.querySelector(`span[lang="${locale}"]`)?.textContent).toBe(name);
    expect(slot?.textContent).toBe(name);

    const trigger = classTokens(tagWith(html, 'data-slot="select-trigger"'));
    expect(trigger.filter((token) => /(^|:)w-/.test(token))).toEqual(["w-auto"]);
    expect(trigger.filter((token) => /(^|:)max-w-/.test(token))).toEqual([]);
  });

  it("accepts only supported locales (open-redirect guard)", () => {
    expect(nextLocale("vi")).toBe("vi");
    expect(nextLocale("zh")).toBe("zh");
    expect(nextLocale("fr")).toBeNull();
    expect(nextLocale("https://evil.example")).toBeNull();
    expect(nextLocale("")).toBeNull();
  });
});

describe("FooterLanguageLinks", () => {
  it("links to the same page in the other locales and marks the current one", () => {
    const { container } = render(<FooterLanguageLinks current="zh" options={options} />);

    const links = Array.from(container.querySelectorAll("a"));
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/vi/privacy", "/en/privacy"]);
    expect(links.map((link) => link.getAttribute("hreflang"))).toEqual(["vi", "en"]);
    expect(links.map((link) => link.getAttribute("lang"))).toEqual(["vi", "en"]);

    const current = container.querySelector('[aria-current="page"]');
    expect(current?.tagName).toBe("SPAN");
    expect(current?.getAttribute("lang")).toBe("zh");
    expect(current?.textContent).toBe("中文");
  });

  it("uses the bare locale path for the landing page", () => {
    nav.pathname = "/";
    const { container } = render(<FooterLanguageLinks current="zh" options={options} />);

    const hrefs = Array.from(container.querySelectorAll("a")).map((link) =>
      link.getAttribute("href"),
    );
    expect(hrefs).toEqual(["/vi", "/en"]);
  });
});
