import { Children, isValidElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleAnalytics } from "@/features/public/GoogleAnalytics";

type ScriptProps = { src?: string; children?: string };

function scripts(): ScriptProps[] {
  const tree = GoogleAnalytics() as ReactElement<{ children: ReactElement<ScriptProps>[] }> | null;
  if (!tree) return [];
  return Children.toArray(tree.props.children).flatMap((child) =>
    isValidElement<ScriptProps>(child) ? [child.props] : [],
  );
}

afterEach(() => vi.unstubAllEnvs());

describe("GoogleAnalytics", () => {
  it("loads the tag on the live site with advertising switched off", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    const [setup, tag] = scripts();
    expect(tag?.src).toBe("https://www.googletagmanager.com/gtag/js?id=G-MSW708GY7M");
    expect(setup?.children).toContain("gtag('config', 'G-MSW708GY7M'");
    expect(setup?.children).toContain("ad_storage: 'denied'");
    expect(setup?.children).toContain("allow_google_signals: false");
  });

  it("loads nothing in development, tests and previews", () => {
    expect(scripts()).toEqual([]);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(scripts()).toEqual([]);
  });
});
