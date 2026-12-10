// @vitest-environment jsdom
import { gsap } from "gsap";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { isReactOwned, observeScenes, type SceneRecipe } from "@/features/motion/observe-scenes";
import { installMotionStubs } from "./helpers-motion";

/**
 * Pages stream behind the (app) loading state: on a full load, Next inserts server
 * HTML into the page before React hydrates it. The motion layer must not move such
 * a node (inline styles the server HTML lacks are a hydration mismatch); it may
 * move nodes React created or hydrated.
 */

installMotionStubs();

const stops: Array<() => void> = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  cleanup();
  document.body.innerHTML = "";
});

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("isReactOwned", () => {
  it("is true for a node React rendered and false for plain inserted HTML", () => {
    const { container } = render(createElement("span", { "data-motion": "probe" }, "hi"));
    const rendered = container.querySelector("span")!;
    const plain = document.createElement("span");

    expect(isReactOwned(rendered)).toBe(true);
    expect(isReactOwned(plain)).toBe(false);
  });
});

describe("observeScenes isReady", () => {
  it("leaves streamed server HTML alone and still animates nodes React inserts", async () => {
    const inserted = vi.fn();
    const recipe: SceneRecipe = { id: "probe", hook: "probe", inserted };
    stops.push(observeScenes({ root: document.body, tweener: gsap, recipes: [recipe], isReady: isReactOwned }));

    // What streaming does: server HTML lands in the DOM with no React fiber yet.
    const streamed = document.createElement("div");
    streamed.setAttribute("data-motion", "probe");
    document.body.append(streamed);
    await flush();

    expect(inserted).not.toHaveBeenCalled();
    expect(streamed.getAttribute("style")).toBeNull();

    // A client navigation: React creates the node.
    render(createElement("div", { "data-motion": "probe" }));
    await flush();

    expect(inserted).toHaveBeenCalledTimes(1);
  });

  it("treats every node as ready by default", async () => {
    const inserted = vi.fn();
    stops.push(
      observeScenes({ root: document.body, tweener: gsap, recipes: [{ id: "probe", hook: "probe", inserted }] }),
    );

    const node = document.createElement("div");
    node.setAttribute("data-motion", "probe");
    document.body.append(node);
    await flush();

    expect(inserted).toHaveBeenCalledTimes(1);
  });
});
