// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import AnalyzeLoading from "@/app/[locale]/(app)/analyze/loading";
import CollectionsLoading from "@/app/[locale]/(app)/collections/loading";
import CollectionLoading from "@/app/[locale]/(app)/collections/[collectionId]/loading";
import StudyLoading from "@/app/[locale]/(app)/collections/[collectionId]/study/loading";

afterEach(cleanup);

function rootOf(container: HTMLElement): HTMLElement {
  const root = container.firstElementChild as HTMLElement;

  // Decorative: the page's own heading is announced when it lands.
  expect(root.getAttribute("aria-hidden")).toBe("true");
  return root;
}

describe("route loading placeholders match their page's shape", () => {
  it("analyze: one input card at the page's width, not a card grid", () => {
    const { container } = render(<AnalyzeLoading />);
    const root = rootOf(container);

    expect(root.getAttribute("data-app-loading")).toBe("analyze");
    expect(root.className).toContain("max-w-3xl");
    expect(container.querySelectorAll("[data-loading-card]")).toHaveLength(1);
    expect(container.querySelector(".grid")).toBeNull();
  });

  it("collections: the tile grid with the page's columns and width", () => {
    const { container } = render(<CollectionsLoading />);
    const root = rootOf(container);

    expect(root.className).toContain("max-w-5xl");
    expect(container.querySelector("ul")?.className).toContain("sm:grid-cols-2 lg:grid-cols-3");
    expect(container.querySelectorAll("[data-loading-tile]").length).toBeGreaterThan(0);
  });

  it("one collection: a single-column card list, not the tile grid", () => {
    const { container } = render(<CollectionLoading />);
    const root = rootOf(container);

    expect(root.className).toContain("max-w-3xl");
    expect(container.querySelector(".grid")).toBeNull();
    expect(container.querySelectorAll("[data-loading-card]").length).toBeGreaterThan(1);
  });

  it("study: one flashcard at the session's width", () => {
    const { container } = render(<StudyLoading />);
    const root = rootOf(container);

    expect(root.className).toContain("max-w-xl");
    expect(container.querySelectorAll("[data-loading-card]")).toHaveLength(1);
  });
});
