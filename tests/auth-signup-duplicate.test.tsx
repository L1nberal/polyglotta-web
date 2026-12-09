// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const signUpMock = authClient.signUp.email as unknown as ReturnType<typeof vi.fn>;
const signInMock = authClient.signIn.email as unknown as ReturnType<typeof vi.fn>;

type Locale = "en" | "vi" | "zh";

function renderCard(locale: Locale = "en", defaultMode: "signup" | "login" = "signup") {
  const catalog = flatten(loadCatalog(locale));

  render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <AuthCard locale={locale} defaultMode={defaultMode} />
    </NextIntlClientProvider>,
  );

  return catalog;
}

function fill(catalog: Record<string, string>, withName: boolean) {
  if (withName) {
    fireEvent.change(screen.getByLabelText(catalog["auth.fields.name"]!), {
      target: { value: "Linh" },
    });
  }

  fireEvent.change(screen.getByLabelText(catalog["auth.fields.email"]!), {
    target: { value: "learner@example.com" },
  });
  fireEvent.change(screen.getByLabelText(catalog["auth.fields.password"]!), {
    target: { value: "TestPass123!" },
  });
}

function submitSignup(catalog: Record<string, string>) {
  fill(catalog, true);
  fireEvent.click(screen.getByRole("button", { name: catalog["auth.submit.signup"]! }));
}

describe("AuthCard duplicate sign-up (AUTH-02, LOC-01)", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    signInMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("maps 409 + EMAIL_ALREADY_REGISTERED to the dedicated message and keeps the form", async () => {
    signUpMock.mockResolvedValue({
      data: null,
      error: { status: 409, code: "EMAIL_ALREADY_REGISTERED" },
    });
    const catalog = renderCard();

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.emailAlreadyRegistered"]);
    expect(screen.queryByText(catalog["auth.verification.title"]!)).toBeNull();
    expect((screen.getByLabelText(catalog["auth.fields.email"]!) as HTMLInputElement).value).toBe(
      "learner@example.com",
    );
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: catalog["auth.submit.signup"]! }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it("maps a 409 without a code to the dedicated message", async () => {
    signUpMock.mockResolvedValue({ data: null, error: { status: 409 } });
    const catalog = renderCard();

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.emailAlreadyRegistered"]);
    expect(screen.queryByText(catalog["auth.verification.title"]!)).toBeNull();
  });

  it("maps the code with another status to the dedicated message", async () => {
    signUpMock.mockResolvedValue({
      data: null,
      error: { status: 400, code: "EMAIL_ALREADY_REGISTERED" },
    });
    const catalog = renderCard();

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.emailAlreadyRegistered"]);
    expect(screen.queryByText(catalog["auth.verification.title"]!)).toBeNull();
  });

  it.each(["vi", "zh"] as const)("localizes the 409 message in %s", async (locale) => {
    signUpMock.mockResolvedValue({
      data: null,
      error: { status: 409, code: "EMAIL_ALREADY_REGISTERED" },
    });
    const catalog = renderCard(locale);

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.emailAlreadyRegistered"]);
    expect(alert.textContent).not.toBe(catalog["auth.formError"]);
  });

  it("keeps the generic message for any other signup error", async () => {
    signUpMock.mockResolvedValue({ data: null, error: { status: 500 } });
    const catalog = renderCard();

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.formError"]);
  });

  it("shows the generic message and re-enables the button when the request rejects", async () => {
    signUpMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    const catalog = renderCard();

    submitSignup(catalog);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.formError"]);
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: catalog["auth.submit.signup"]! }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
  });

  it("shows the verification card after a successful signup", async () => {
    signUpMock.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const catalog = renderCard();

    submitSignup(catalog);

    expect(await screen.findByText(catalog["auth.verification.title"]!)).toBeTruthy();
  });

  it("keeps the login failure generic", async () => {
    signInMock.mockResolvedValue({ data: null, error: { status: 401 } });
    const catalog = renderCard("en", "login");

    fill(catalog, false);
    fireEvent.click(screen.getByRole("button", { name: catalog["auth.submit.login"]! }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(catalog["auth.formError"]);
  });
});
