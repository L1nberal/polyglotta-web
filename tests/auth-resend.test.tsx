// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { fetchVerificationCooldown, requestVerificationResend } from "@/features/auth/auth-requests";
import { VerificationCard } from "@/features/auth/VerificationCard";

const sendMock = authClient.sendVerificationEmail as unknown as ReturnType<typeof vi.fn>;

/** GET /api/verification-email/cooldown answers with this many seconds. */
const fetchMock = vi.fn();

function cooldownResponse(seconds: number) {
  return new Response(JSON.stringify({ retryAfterSeconds: seconds }), { status: 200 });
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => cooldownResponse(0));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toEqual({ status: "sent" });
  });

  it("returns false when the result carries an error object", async () => {
    sendMock.mockResolvedValue({ data: null, error: { status: 429, message: "rate limited" } });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toEqual({ status: "failed" });
  });

  it("returns false when the request rejects", async () => {
    sendMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toEqual({ status: "failed" });
  });

  it("returns the API's remaining seconds when the cooldown refuses the resend", async () => {
    sendMock.mockResolvedValue({
      data: null,
      error: { status: 429, code: "VERIFICATION_RESEND_COOLDOWN", retryAfterSeconds: 42 },
    });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toEqual({
      status: "cooldown",
      retryAfterSeconds: 42,
    });
  });

  it("treats an unrelated 429 (another limiter) as a plain failure", async () => {
    sendMock.mockResolvedValue({ data: null, error: { status: 429, message: "Too many requests" } });

    expect(await requestVerificationResend({ email: "a@b.co", callbackURL: "http://x/en/onboarding" })).toEqual({ status: "failed" });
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

describe("fetchVerificationCooldown", () => {
  it("returns the seconds the API reports for the email", async () => {
    fetchMock.mockResolvedValue(cooldownResponse(37));

    expect(await fetchVerificationCooldown("a+b@c.co")).toBe(37);
    expect(String(fetchMock.mock.calls[0]![0])).toContain(
      "/api/verification-email/cooldown?email=a%2Bb%40c.co",
    );
  });

  it("fails open to 0 on an error status, a bad body or a network failure", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    expect(await fetchVerificationCooldown("a@b.co")).toBe(0);

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ retryAfterSeconds: "x" })));
    expect(await fetchVerificationCooldown("a@b.co")).toBe(0);

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await fetchVerificationCooldown("a@b.co")).toBe(0);
  });
});

describe("VerificationCard resend cooldown", () => {
  beforeEach(() => sendMock.mockReset());

  it("asks the API for the remaining time on entry and counts down with the button disabled", async () => {
    fetchMock.mockImplementation(async () => cooldownResponse(45));
    renderCard();

    const button = (await screen.findByRole("button", {
      name: "Resend in 45s",
    })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("email=learner%40example.com");

    fireEvent.click(button);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("re-enables the button when the countdown reaches zero", async () => {
    // Fake timers from the start so the countdown's own timer is controllable;
    // shouldAdvanceTime keeps findBy* polling alive.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock.mockImplementation(async () => cooldownResponse(2));
    renderCard();
    await screen.findByRole("button", { name: "Resend in 2s" });

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("button").textContent).toBe("Resend in 1s");
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.textContent).toBe(en["auth.verification.resend"]);
    expect(button.disabled).toBe(false);
  });

  it("starts the countdown from a refused resend and explains why", async () => {
    sendMock.mockResolvedValue({
      data: null,
      error: { status: 429, code: "VERIFICATION_RESEND_COOLDOWN", retryAfterSeconds: 30 },
    });
    renderCard();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button"));

    expect((await screen.findByRole("status")).textContent).toBe(en["auth.verification.cooldown"]);
    expect(screen.getByRole("button").textContent).toBe("Resend in 30s");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the API's new cooldown after a successful resend", async () => {
    sendMock.mockResolvedValue({ data: { status: true }, error: null });
    renderCard();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fetchMock.mockImplementation(async () => cooldownResponse(60));

    fireEvent.click(screen.getByRole("button"));

    expect((await screen.findByRole("status")).textContent).toBe(en["auth.verification.resent"]);
    expect((await screen.findByRole("button", { name: "Resend in 60s" })) as HTMLButtonElement).toBeTruthy();
  });

  it("asks nothing on entry when the email is not known yet", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
        <VerificationCard locale="en" reason="unlinked" />
      </NextIntlClientProvider>,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("localizes the countdown in vi", async () => {
    fetchMock.mockImplementation(async () => cooldownResponse(9));
    renderCard("vi");

    expect(await screen.findByRole("button", { name: "Gửi lại sau 9 giây" })).toBeTruthy();
  });
});
