// @vitest-environment jsdom
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { requestVerificationResend } from "@/features/auth/auth-requests";
import { VerificationCard } from "@/features/auth/VerificationCard";

const sendMock = authClient.sendVerificationEmail as unknown as ReturnType<typeof vi.fn>;

function Probe() {
  const t = useTranslations("auth");
  const [clicked, setClicked] = useState(false);

  return (
    <div>
      <button type="button" onClick={() => setClicked(true)}>
        {t("verification.resend")}
      </button>
      {clicked ? <p role="status">{t("verification.resent")}</p> : null}
    </div>
  );
}

function renderCard(locale: "en" | "vi" = "en", email = "learner@example.com") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <VerificationCard email={email} locale={locale} />
    </NextIntlClientProvider>,
  );
}

const en = flatten(loadCatalog("en"));
const vi_ = flatten(loadCatalog("vi"));

describe("jsdom harness", () => {
  it("jsdom harness renders and dispatches events", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <Probe />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(window.location.origin.startsWith("http")).toBe(true);
  });
});

describe("requestVerificationResend (AUTH-03)", () => {
  beforeEach(() => {
    sendMock.mockReset();
  });

  it("returns true when the result carries no error", async () => {
    sendMock.mockResolvedValue({ data: { status: true }, error: null });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toBe(true);
  });

  it("returns false when the result carries an error object", async () => {
    sendMock.mockResolvedValue({ data: null, error: { status: 429, message: "rate limited" } });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toBe(false);
  });

  it("returns false when the request rejects", async () => {
    sendMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toBe(false);
  });

  it("forwards email and callbackURL", async () => {
    sendMock.mockResolvedValue({ data: {}, error: null });

    await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" });

    expect(sendMock).toHaveBeenCalledWith({ email: "a@b.co", callbackURL: "http://x/en/onboarding" });
  });
});

describe("VerificationCard resend states (UI-SPEC E2)", () => {
  beforeEach(() => {
    sendMock.mockReset();
  });

  it("starts idle: email shown, Resend enabled, no alert or status", () => {
    renderCard();

    expect(screen.getByText("learner@example.com")).toBeTruthy();
    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.textContent).toBe(en["auth.verification.resend"]);
    expect(button.disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the alert, not the status, when the result is an error", async () => {
    sendMock.mockResolvedValue({ data: null, error: { status: 500 } });
    renderCard();

    fireEvent.click(screen.getByRole("button"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["auth.formError"]);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(en["auth.verification.resent"])).toBeNull();
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the alert when the request rejects", async () => {
    sendMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    renderCard();

    fireEvent.click(screen.getByRole("button"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["auth.formError"]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the status, not the alert, after a successful resend", async () => {
    sendMock.mockResolvedValue({ data: { status: true }, error: null });
    renderCard();

    fireEvent.click(screen.getByRole("button"));

    const status = await screen.findByRole("status");
    expect(status.textContent).toBe(en["auth.verification.resent"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("disables the button while pending and sends no second request on a second click", async () => {
    let resolveSend: (value: unknown) => void = () => {};
    sendMock.mockReturnValue(new Promise((resolve) => (resolveSend = resolve)));
    renderCard();

    fireEvent.click(screen.getByRole("button"));

    const pending = (await screen.findByRole("button")) as HTMLButtonElement;
    await waitFor(() => expect(pending.disabled).toBe(true));
    expect(pending.textContent).toBe(en["auth.pending"]);

    fireEvent.click(pending);
    expect(sendMock).toHaveBeenCalledTimes(1);

    resolveSend({ data: { status: true }, error: null });

    const status = await screen.findByRole("status");
    expect(status.textContent).toBe(en["auth.verification.resent"]);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it("localizes the failure line in vi", async () => {
    sendMock.mockResolvedValue({ data: null, error: { status: 500 } });
    renderCard("vi");

    fireEvent.click(screen.getByRole("button"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(vi_["auth.formError"]);
  });

  it("forwards the localized onboarding callbackURL", async () => {
    sendMock.mockResolvedValue({ data: {}, error: null });
    renderCard("en", "x@y.co");

    fireEvent.click(screen.getByRole("button"));
    await screen.findByRole("status");

    expect(sendMock).toHaveBeenCalledWith({
      email: "x@y.co",
      callbackURL: `${window.location.origin}/en/onboarding`,
    });
  });
});
