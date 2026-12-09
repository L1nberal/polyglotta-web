// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, render, screen } from "@testing-library/react";
import { loadCatalog } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/collections/collections-api", () => ({
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  deleteCollection: vi.fn(),
}));

import { CollectionActions } from "@/features/collections/CollectionActions";
import { CollectionTile } from "@/features/collections/CollectionTile";
import { StatusProvider } from "@/features/collections/StatusContext";

afterEach(cleanup);

/** Class tokens, never substrings: px-2 is a substring of px-2.5. */
function tokens(element: Element | null | undefined): string[] {
  return (element?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

function summary(isDefault: boolean) {
  return {
    id: isDefault ? "c-default" : "c-user",
    name: isDefault ? null : "Travel",
    isDefault,
    cardCount: 3,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function renderTile(isDefault: boolean) {
  return render(
    <CollectionTile
      collection={summary(isDefault)}
      displayName={isDefault ? "Default" : "Travel"}
      cardCountLabel="3 cards"
      updatedLabel="Updated today"
      defaultBadgeLabel="Default"
      href="/en/collections/x"
      studyAction={<a data-testid="study">Study</a>}
      actions={<button data-testid="rename">Rename</button>}
    />,
  );
}

describe("CollectionTile equal-height layout", () => {
  for (const isDefault of [true, false]) {
    describe(isDefault ? "default tile" : "user tile", () => {
      it("fills its stretched grid item", () => {
        const { container } = renderTile(isDefault);
        const card = container.querySelector('[data-motion="tile"]');
        expect(tokens(card)).toContain("h-full");
      });

      it("lets the card content grow and pins the actions row to the bottom", () => {
        const { container } = renderTile(isDefault);
        const content = container.querySelector('[data-slot="card-content"]');
        expect(tokens(content)).toContain("flex-1");
        expect(tokens(content)).toContain("flex-col");

        const study = screen.getByTestId("study");
        const row = study.parentElement?.parentElement;
        const rowTokens = tokens(row);
        for (const token of ["mt-auto", "relative", "z-10", "flex-wrap", "justify-end"]) {
          expect(rowTokens).toContain(token);
        }
        expect(tokens(study.parentElement)).toContain("mr-auto");
      });

      it("keeps the stretched name link outside the actions row", () => {
        const { container } = renderTile(isDefault);
        const link = container.querySelector('a[href="/en/collections/x"]');
        expect(tokens(link)).toEqual(
          expect.arrayContaining(["after:absolute", "after:inset-0"]),
        );
        expect(link?.contains(screen.getByTestId("study"))).toBe(false);
        expect(link?.contains(screen.getByTestId("rename"))).toBe(false);
      });
    });
  }
});

function renderActions(props: { compact?: boolean; isDefault?: boolean }) {
  return render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <StatusProvider>
        <CollectionActions
          collection={{ id: "c1", name: "Travel", isDefault: props.isDefault ?? false, cardCount: 3 }}
          displayName="Travel"
          locale="en"
          compact={props.compact}
        />
      </StatusProvider>
    </NextIntlClientProvider>,
  );
}

describe("CollectionActions compact prop", () => {
  it("tightens the row gap and the ghost buttons when compact", () => {
    const { container } = renderActions({ compact: true });
    const root = container.firstElementChild;
    expect(tokens(root)).toContain("gap-1");
    expect(tokens(root)).not.toContain("gap-2");

    for (const label of ["Rename Travel", "Delete Travel"]) {
      const button = screen.getByRole("button", { name: label });
      const classes = tokens(button);
      expect(classes).toContain("px-2");
      expect(classes).toContain("gap-1.5");
      expect(classes).not.toContain("px-4");
      expect(classes).not.toContain("gap-2");
      expect(classes).toContain("max-md:min-h-11");
      expect(classes).toContain("md:h-8");
    }
  });

  it("keeps today's classes when not compact", () => {
    const { container } = renderActions({});
    const root = container.firstElementChild;
    expect(tokens(root)).toContain("gap-2");
    expect(tokens(root)).not.toContain("gap-1");

    for (const label of ["Rename Travel", "Delete Travel"]) {
      const classes = tokens(screen.getByRole("button", { name: label }));
      expect(classes).toContain("px-4");
      expect(classes).not.toContain("px-2");
      expect(classes).not.toContain("gap-1.5");
    }
  });
});

describe("collections grid page source", () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
  const gridPage = read("src/app/[locale]/(app)/collections/page.tsx");
  const detailPage = read("src/app/[locale]/(app)/collections/[collectionId]/page.tsx");

  it("passes compact to the tile actions and px-3 to the Study button", () => {
    expect(gridPage).toMatch(/<CollectionActions[\s\S]*?\bcompact\b[\s\S]*?\/>/);
    expect(gridPage).toMatch(/className="relative z-10 px-3"/);
  });

  it("leaves the detail header on the default (non-compact) row", () => {
    expect(detailPage).not.toMatch(/\bcompact\b/);
  });
});
