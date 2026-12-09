// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn(), social: vi.fn() },
    sendVerificationEmail: vi.fn(),
    signOut: vi.fn(),
  },
}));

import { authClient } from "@/lib/auth-client";
import { AuthCard } from "@/features/auth/AuthCard";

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

const socialMock = authClient.signIn.social as unknown as ReturnType<typeof vi.fn>;
const sendMock = authClient.sendVerificationEmail as unknown as ReturnType<typeof vi.fn>;

type Locale = "en" | "vi" | "zh";

function renderCard(oauthError: string | undefined, locale: Locale = "en") {
  const catalog = flatten(loadCatalog(locale));

  render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <AuthCard locale={locale} defaultMode="signup" oauthError={oauthError} />
    </NextIntlClientProvider>,
  );

  return catalog;
}

describe("AuthCard after a failed Google sign-in", () => {
  beforeEach(() => {
    socialMock.mockReset();
    sendMock.mockReset();
  });

  afterEach(() => cleanup());

  it("shows the verification screen for an unverified account (account_not_linked)", () => {
    const t = renderCard("account_not_linked");

    expect(screen.getByText(t["auth.verification.title"]!)).toBeTruthy();
    expect(screen.getByText(t["auth.verification.unlinkedBody"]!)).toBeTruthy();
    // The email is unknown after the redirect, so the card asks for it.
    expect(screen.getByLabelText(t["auth.fields.email"]!)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t["auth.submit.signup"]! })).toBeNull();
  });

  it("resends the verification email to the address the learner types", async () => {
    sendMock.mockResolvedValue({ data: { status: true }, error: null });
    const t = renderCard("account_not_linked");

    fireEvent.change(screen.getByLabelText(t["auth.fields.email"]!), {
      target: { value: "  learner@example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: t["auth.verification.resend"]! }));

    await screen.findByRole("status");
    expect(sendMock).toHaveBeenCalledWith({
      email: "learner@example.com",
      callbackURL: `${window.location.origin}/en/onboarding`,
    });
  });

  it("does not send when the typed email is invalid, and says why", () => {
    const t = renderCard("account_not_linked");

    fireEvent.change(screen.getByLabelText(t["auth.fields.email"]!), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: t["auth.verification.resend"]! }));

    expect(sendMock).not.toHaveBeenCalled();
    expect(screen.getByText(t["auth.errors.emailInvalid"]!)).toBeTruthy();
  });

  it.each(["state_mismatch", "access_denied", "something_unknown"])(
    "keeps the form and shows a retry message for %s",
    (code) => {
      const t = renderCard(code);

      expect(screen.getByRole("alert").textContent).toBe(t["auth.googleError"]);
      expect(screen.getByRole("button", { name: t["auth.google"]! })).toBeTruthy();
      expect(screen.queryByText(t["auth.verification.title"]!)).toBeNull();
    },
  );

  it("shows no error without an oauth error", () => {
    renderCard(undefined);

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("localizes the verification screen in vi", () => {
    const t = renderCard("account_not_linked", "vi");

    expect(screen.getByText(t["auth.verification.unlinkedBody"]!)).toBeTruthy();
  });
});

describe("AuthCard Google button", () => {
  beforeEach(() => socialMock.mockReset());
  afterEach(() => cleanup());

  it("asks the API to send failures back to the current page, not to the API", async () => {
    socialMock.mockResolvedValue({ data: {}, error: null });
    const t = renderCard(undefined);

    fireEvent.click(screen.getByRole("button", { name: t["auth.google"]! }));

    await vi.waitFor(() => expect(socialMock).toHaveBeenCalledTimes(1));
    expect(socialMock.mock.calls[0]![0]).toMatchObject({
      provider: "google",
      errorCallbackURL: `${window.location.origin}${window.location.pathname}`,
    });
  });
});
