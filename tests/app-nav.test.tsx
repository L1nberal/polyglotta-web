// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

let pathname = "/en/analyze";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

import { AppNav } from "@/features/shell/AppNav";

function renderNav(locale: "en" | "vi") {
  const catalog = flatten(loadCatalog(locale));
  render(
    <AppNav
      locale={locale}
      labels={{
        main: catalog["nav.mainLabel"]!,
        analyze: catalog["nav.analyze"]!,
        collections: catalog["nav.collections"]!,
      }}
    />,
  );
  return catalog;
}

afterEach(cleanup);

describe("AppNav (SCAN-01, D-04)", () => {
  it("links Analyze and Collections under the locale in en", () => {
    pathname = "/en/analyze";
    const catalog = renderNav("en");

    expect(screen.getByRole("navigation", { name: catalog["nav.mainLabel"] })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Analyze" }).getAttribute("href")).toBe("/en/analyze");
    expect(screen.getByRole("link", { name: "Collections" }).getAttribute("href")).toBe(
      "/en/collections",
    );
  });

  it("links Analyze and Collections under the locale in vi", () => {
    pathname = "/vi/collections";
    const catalog = renderNav("vi");

    expect(catalog["nav.collections"]).toBe("Bộ thẻ");
    expect(screen.getByRole("link", { name: catalog["nav.analyze"]! }).getAttribute("href")).toBe(
      "/vi/analyze",
    );
    expect(
      screen.getByRole("link", { name: catalog["nav.collections"]! }).getAttribute("href"),
    ).toBe("/vi/collections");
  });

  it("marks only the link matching the pathname with aria-current=page", () => {
    pathname = "/en/analyze";
    renderNav("en");

    const analyze = screen.getByRole("link", { name: "Analyze" });
    const collections = screen.getByRole("link", { name: "Collections" });
    expect(analyze.getAttribute("aria-current")).toBe("page");
    expect(analyze.className).toContain("border-primary");
    expect(collections.getAttribute("aria-current")).toBeNull();
    expect(collections.className).toContain("text-muted-foreground");
  });

  it("moves the active marker to Collections on the grid page", () => {
    pathname = "/en/collections";
    renderNav("en");

    expect(screen.getByRole("link", { name: "Collections" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("link", { name: "Analyze" }).getAttribute("aria-current")).toBeNull();
  });

  it("keeps Collections active on a collection detail page", () => {
    pathname = "/en/collections/abc";
    renderNav("en");

    const collections = screen.getByRole("link", { name: "Collections" });
    expect(collections.getAttribute("aria-current")).toBe("page");
    expect(collections.className).toContain("border-primary");
    expect(screen.getByRole("link", { name: "Analyze" }).getAttribute("aria-current")).toBeNull();
  });

  it("marks the clicked link at once and shows a bar until the new page lands", () => {
    pathname = "/en/analyze";
    const catalog = { main: "Main", analyze: "Analyze", collections: "Collections" };
    const { container, rerender } = render(<AppNav locale="en" labels={catalog} />);
    const collections = screen.getByRole("link", { name: "Collections" });

    fireEvent.click(collections);

    expect(collections.className).toContain("border-primary");
    expect(screen.getByRole("link", { name: "Analyze" }).className).not.toContain("border-primary");
    // aria-current stays on the page that is really shown.
    expect(screen.getByRole("link", { name: "Analyze" }).getAttribute("aria-current")).toBe("page");
    expect(container.querySelector("[data-nav-pending]")).not.toBeNull();

    pathname = "/en/collections";
    rerender(<AppNav locale="en" labels={catalog} />);

    expect(container.querySelector("[data-nav-pending]")).toBeNull();
    expect(collections.getAttribute("aria-current")).toBe("page");
  });

  it("does not mark a link opened in a new tab", () => {
    pathname = "/en/analyze";
    const { container } = render(
      <AppNav locale="en" labels={{ main: "Main", analyze: "Analyze", collections: "Collections" }} />,
    );

    fireEvent.click(screen.getByRole("link", { name: "Collections" }), { metaKey: true });

    expect(container.querySelector("[data-nav-pending]")).toBeNull();
  });
});
