// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { installSelectPolyfills } from "./helpers-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

let pathname = "/en/analyze";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("@/features/auth/LogoutButton", () => ({
  LogoutButton: ({ label }: { label: string }) => createElement("button", null, label),
}));
vi.mock("@/features/tour/TourHelpMenu", () => ({
  TourHelpMenu: () => createElement("button", null, "help"),
}));

import { AppHeader } from "@/features/shell/AppHeader";
import { AppNav } from "@/features/shell/AppNav";

afterEach(cleanup);

/** Class tokens of the first element whose markup carries the given data-slot. */
function classesOf(markup: string, slot: string): string[] {
  const tag = new RegExp(`<[^>]*data-slot="${slot}"[^>]*>`).exec(markup)?.[0] ?? "";
  const cls = /class="([^"]*)"/.exec(tag)?.[1] ?? "";
  return cls.split(/\s+/).filter(Boolean);
}

function expectNoLegacyWeightOrRing(markup: string) {
  expect(markup).not.toContain("font-medium");
  expect(markup).not.toContain("ring-ring/50");
}

describe("form control skin (D-21)", () => {
  it("Input is rounded-lg on bg-card with the 80% focus ring", () => {
    const markup = renderToStaticMarkup(<Input />);
    const classes = classesOf(markup, "input");
    expect(classes).toContain("rounded-lg");
    expect(classes).toContain("border-input");
    expect(classes).toContain("bg-card");
    expect(classes).toContain("focus-visible:ring-ring/80");
    expect(classes).toContain("text-base");
    expectNoLegacyWeightOrRing(markup);
  });

  it("Textarea is rounded-lg on bg-card with the 80% focus ring", () => {
    const markup = renderToStaticMarkup(<Textarea />);
    const classes = classesOf(markup, "textarea");
    expect(classes).toContain("rounded-lg");
    expect(classes).toContain("border-input");
    expect(classes).toContain("bg-card");
    expect(classes).toContain("focus-visible:ring-ring/80");
    expectNoLegacyWeightOrRing(markup);
  });

  it("SelectTrigger is rounded-lg on bg-card with the 80% focus ring", () => {
    const markup = renderToStaticMarkup(
      <Select value="a">
        <SelectTrigger aria-label="x">
          <SelectValue>A</SelectValue>
        </SelectTrigger>
      </Select>,
    );
    const classes = classesOf(markup, "select-trigger");
    expect(classes).toContain("rounded-lg");
    expect(classes).toContain("border-input");
    expect(classes).toContain("bg-card");
    expect(classes).toContain("focus-visible:ring-ring/80");
    expect(classes).toContain("data-[size=default]:h-9");
    expect(classes).toContain("data-[size=default]:max-md:h-11");
    expect(markup).toContain('data-size="default"');
    expectNoLegacyWeightOrRing(markup);

    const small = renderToStaticMarkup(
      <Select value="a">
        <SelectTrigger aria-label="x" size="sm">
          <SelectValue>A</SelectValue>
        </SelectTrigger>
      </Select>,
    );
    expect(classesOf(small, "select-trigger")).toContain("data-[size=sm]:h-8");
    expect(small).toContain('data-size="sm"');
  });

  it("TabsList is rounded-xl on bg-muted and the trigger rounded-lg, active on bg-card (D-35)", () => {
    const markup = renderToStaticMarkup(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const list = classesOf(markup, "tabs-list");
    expect(list).toContain("rounded-xl");
    expect(list).not.toContain("rounded-full");
    expect(list).toContain("bg-muted");
    const trigger = classesOf(markup, "tabs-trigger");
    expect(trigger).toContain("rounded-lg");
    expect(trigger).not.toContain("rounded-full");
    expect(trigger).toContain("font-semibold");
    expect(trigger).toContain("whitespace-nowrap");
    expect(trigger).toContain("text-muted-foreground");
    expect(trigger).toContain("data-active:bg-card");
    expect(trigger).toContain("data-active:text-foreground");
    expect(trigger).toContain("focus-visible:ring-ring/80");
    expectNoLegacyWeightOrRing(markup);
  });

  it("Badge is rounded-md, not a pill (D-35)", () => {
    const markup = renderToStaticMarkup(<Badge>New</Badge>);
    const classes = classesOf(markup, "badge");
    expect(classes).toContain("rounded-md");
    expect(classes).not.toContain("rounded-full");
  });

  it("Card is rounded-2xl with matching rounded-t-2xl header and rounded-b-2xl footer (D-35)", () => {
    const markup = renderToStaticMarkup(
      <Card>
        <CardHeader>Title</CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Foot</CardFooter>
      </Card>,
    );
    const card = classesOf(markup, "card");
    expect(card).toContain("rounded-2xl");
    expect(card).not.toContain("rounded-3xl");
    expect(classesOf(markup, "card-header")).toContain("rounded-t-2xl");
    expect(classesOf(markup, "card-footer")).toContain("rounded-b-2xl");
    expect(markup).not.toContain("rounded-t-3xl");
    expect(markup).not.toContain("rounded-b-3xl");
  });

  it("Label is semibold", () => {
    const markup = renderToStaticMarkup(<Label>Name</Label>);
    expect(classesOf(markup, "label")).toContain("font-semibold");
    expectNoLegacyWeightOrRing(markup);
  });
});

/** Radix poppers measure with ResizeObserver, which jsdom lacks. */
function stubResizeObserver() {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
}

function slotClasses(slot: string): string[] {
  const el = document.body.querySelector(`[data-slot="${slot}"]`);
  return (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("dialog, alert dialog and menu skin (D-21)", () => {
  it("DialogContent is rounded-2xl p-6 with a Baloo 2 title and a bg-foreground/40 overlay", () => {
    render(
      <Dialog open>
        <DialogContent closeLabel="Close">
          <DialogHeader>
            <DialogTitle>Rename</DialogTitle>
            <DialogDescription>Pick a name</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );
    const content = slotClasses("dialog-content");
    expect(content).toContain("rounded-2xl");
    expect(content).not.toContain("rounded-3xl");
    expect(content).toContain("p-6");
    expect(slotClasses("dialog-close")).toContain("rounded-lg");
    expect(slotClasses("dialog-title")).toContain("font-heading");
    expect(slotClasses("dialog-title")).toContain("font-semibold");
    expect(slotClasses("dialog-overlay")).toContain("bg-foreground/40");
    expect(slotClasses("dialog-close")).toContain("focus-visible:ring-ring/80");
    expect(document.body.innerHTML).not.toContain("ring-ring/50");
  });

  it("AlertDialogContent is rounded-2xl p-6 with a Baloo 2 title and lets callers keep the destructive confirm classes", () => {
    render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Delete</AlertDialogTitle>
          <AlertDialogDescription>Sure?</AlertDialogDescription>
          <AlertDialogAction className="bg-destructive text-white">Delete</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>,
    );
    expect(slotClasses("alert-dialog-content")).toContain("rounded-2xl");
    expect(slotClasses("alert-dialog-content")).not.toContain("rounded-3xl");
    expect(slotClasses("alert-dialog-content")).toContain("p-6");
    expect(slotClasses("alert-dialog-title")).toContain("font-heading");
    expect(slotClasses("alert-dialog-overlay")).toContain("bg-foreground/40");
    const action = slotClasses("alert-dialog-action");
    expect(action).toContain("bg-destructive");
    expect(action).toContain("text-white");
  });

  it("DropdownMenuContent is rounded-xl p-1 and items are rounded-lg with accent focus (D-35)", () => {
    stubResizeObserver();
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const content = slotClasses("dropdown-menu-content");
    expect(content).toContain("rounded-xl");
    expect(content).not.toContain("rounded-2xl");
    expect(content).toContain("p-1");
    expect(content).toContain("min-w-40");
    const item = slotClasses("dropdown-menu-item");
    expect(item).toContain("rounded-lg");
    expect(item).toContain("focus:bg-accent");
    expect(item).toContain("min-h-11");
    expect(item).not.toContain("font-medium");
  });

  it("SelectContent is rounded-xl p-1 and its items rounded-lg with the indigo highlight and checked state (G-06-3.6)", () => {
    installSelectPolyfills();
    render(
      <Select open value="b">
        <SelectTrigger aria-label="Pick">
          <SelectValue>B</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
          <SelectItem value="b">B</SelectItem>
        </SelectContent>
      </Select>,
    );
    const content = slotClasses("select-content");
    expect(content).toContain("rounded-xl");
    expect(content).toContain("p-1");
    expect(content).not.toContain("p-1.5");
    const items = [...document.body.querySelectorAll('[data-slot="select-item"]')];
    expect(items).toHaveLength(2);
    for (const element of items) {
      const item = (element.getAttribute("class") ?? "").split(/\s+/);
      expect(item).toContain("rounded-lg");
      expect(item).not.toContain("rounded-md");
      expect(item).toContain("focus:bg-primary/8");
      expect(item).toContain("data-[state=checked]:bg-primary/10");
      expect(item).toContain("data-[state=checked]:text-primary");
      expect(item).toContain("min-h-11");
      expect(item).toContain("md:min-h-8");
      expect(item).toContain("whitespace-normal");
      expect(item).toContain("break-words");
    }
    const checked = items.find((element) => element.getAttribute("data-state") === "checked");
    expect(checked?.textContent).toContain("B");
  });
});

describe("app shell skin (D-21, D-24)", () => {
  it("AppHeader is bg-card with one aria-hidden mascot before the brand and no h-14", () => {
    const html = renderToStaticMarkup(
      <AppHeader locale="en" brand="Polyglot" logoutLabel="Log out" helpLabel="Help" showTourLabel="Tour" />,
    );
    expect(html).toContain("bg-card");
    expect(html).not.toContain("h-14");
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)?.length).toBe(1);
    expect(html.indexOf("<svg")).toBeLessThan(html.indexOf("Polyglot"));
    expect(html).toContain('width="24"');
    expect(html).toContain("Log out");
  });

  it("AppNav is bg-card at h-10 with rounded-t-lg hover:bg-accent links and a primary active border", () => {
    pathname = "/en/analyze";
    const html = renderToStaticMarkup(
      <AppNav locale="en" labels={{ main: "Main", analyze: "Analyze", collections: "Collections" }} />,
    );
    expect(html).toContain("bg-card");
    expect(html).toContain("h-10");
    const links = html.match(/<a [^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toContain("rounded-t-lg");
      expect(link).toContain("hover:bg-accent");
    }
    const active = links.find((l) => l.includes('aria-current="page"')) ?? "";
    expect(active).toContain("border-primary");
    expect(active).toContain("text-foreground");
    const inactive = links.find((l) => !l.includes("aria-current")) ?? "";
    expect(inactive).toContain("text-muted-foreground");
  });
});
