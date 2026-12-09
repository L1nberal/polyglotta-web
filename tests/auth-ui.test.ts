import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderLocalized } from "./helpers";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn(), social: vi.fn() },
    sendVerificationEmail: vi.fn(),
    signOut: vi.fn(),
  },
}));

import { AuthCard } from "@/features/auth/AuthCard";
import {
  validateEmail,
  validateName,
  validatePassword,
} from "@/features/auth/validation";

const src = (relative: string) =>
  readFileSync(resolve(process.cwd(), "src", relative), "utf8");

describe("auth field validation (D-09)", () => {
  it("requires a name", () => {
    expect(validateName("")).toBe("nameRequired");
    expect(validateName("   ")).toBe("nameRequired");
    expect(validateName("Linh")).toBeNull();
  });

  it("checks email format", () => {
    expect(validateEmail("")).toBe("emailRequired");
    expect(validateEmail("not-an-email")).toBe("emailInvalid");
    expect(validateEmail("a@b")).toBe("emailInvalid");
    expect(validateEmail("a@b.co")).toBeNull();
  });

  it("requires passwords of at least 8 characters", () => {
    expect(validatePassword("short")).toBe("passwordTooShort");
    expect(validatePassword("12345678")).toBeNull();
  });
});

describe("AuthCard (D-08, D-10)", () => {
  const html = renderLocalized("en", createElement(AuthCard, { locale: "en" }));

  it("renders signup and login as tabs on one surface", () => {
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)?.length).toBe(2);
  });

  it("renders the signup fields with no errors before interaction", () => {
    expect(html).toContain('name="name"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).not.toContain('role="alert"');
  });

  it("places the Google button below the email/password fields", () => {
    const passwordAt = html.indexOf('name="password"');
    const googleAt = html.indexOf("Continue with Google");

    expect(passwordAt).toBeGreaterThan(-1);
    expect(googleAt).toBeGreaterThan(passwordAt);
  });

  it("shows the Google logo as a decorative static image inside the Google button", () => {
    const googleAt = html.indexOf("Continue with Google");
    const buttonStart = html.lastIndexOf("<button", googleAt);
    const button = html.slice(buttonStart, googleAt);
    expect(button).toMatch(/<img[^>]*src="\/google-g\.svg"[^>]*alt=""|<img[^>]*alt=""[^>]*src="\/google-g\.svg"/);
    expect(existsSync(new URL("../public/google-g.svg", import.meta.url))).toBe(true);
  });

  it("opens on the login tab for the sign-in route", () => {
    const login = renderLocalized(
      "en",
      createElement(AuthCard, { locale: "en", defaultMode: "login" }),
    );

    expect(login).not.toContain('name="name"');
    expect(login).toContain('name="email"');
  });
});

describe("auth wiring", () => {
  const card = src("features/auth/AuthCard.tsx");

  it("validates on blur, calls Google social sign-in and handles unverified sign-in", () => {
    expect(card).toContain("onBlur");
    expect(card).toContain("signIn.social");
    expect(card).toContain("EMAIL_NOT_VERIFIED");
    expect(card).toContain("VerificationCard");
    expect(src("features/auth/VerificationCard.tsx")).toContain("requestVerificationResend");
    expect(src("features/auth/auth-requests.ts")).toContain("authClient.sendVerificationEmail");
  });

  it("offers logout from the app shell (AUTH-05)", () => {
    expect(src("features/auth/LogoutButton.tsx")).toContain("signOutAndRedirect");
    expect(src("features/auth/auth-requests.ts")).toContain("authClient.signOut");
    expect(src("app/[locale]/(app)/layout.tsx")).toContain("AppHeader");
    expect(src("app/[locale]/(auth)/onboarding/page.tsx")).toContain("AppHeader");
    expect(src("features/shell/AppHeader.tsx")).toContain("LogoutButton");
  });

  it("has no manual language switcher (D-16)", () => {
    expect(card.toLowerCase()).not.toContain("switcher");
    expect(src("app/[locale]/(app)/layout.tsx").toLowerCase()).not.toContain("switcher");
    expect(src("features/shell/AppHeader.tsx").toLowerCase()).not.toContain("switcher");
  });

  // The API-side halves (7-day session, Google credentials from env) moved to
  // polyglot-api tests/auth-config.test.ts when the repos were split.
  it("never puts the Google client secret in the auth UI", () => {
    expect(card).not.toContain("GOOGLE_CLIENT_SECRET");
  });
});
