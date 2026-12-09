// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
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
import { signOutAndRedirect } from "@/features/auth/auth-requests";
import { LogoutButton } from "@/features/auth/LogoutButton";

const signOutMock = authClient.signOut as unknown as ReturnType<typeof vi.fn>;

function renderButton(locale: "en" | "vi" = "en") {
  return render(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      <LogoutButton locale={locale} label="Log out" />
    </NextIntlClientProvider>,
  );
}

const en = flatten(loadCatalog("en"));
const vi_ = flatten(loadCatalog("vi"));

beforeEach(() => {
  // Braced on purpose: an expression body would return the mock, which vitest
  // would then run as a cleanup callback.
  signOutMock.mockReset();
});

describe("signOutAndRedirect (AUTH-05)", () => {
  it("navigates once to the localized signup page and resolves true on success", async () => {
    signOutMock.mockResolvedValue({ data: { success: true }, error: null });
    const navigate = vi.fn();

    expect(await signOutAndRedirect("en", navigate)).toBe(true);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/en/signup");
  });

  it("resolves false and never navigates when signOut returns an error", async () => {
    signOutMock.mockResolvedValue({ data: null, error: { status: 500 } });
    const navigate = vi.fn();

    expect(await signOutAndRedirect("en", navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("resolves false and never navigates when signOut rejects", async () => {
    signOutMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    const navigate = vi.fn();

    expect(await signOutAndRedirect("vi", navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("LogoutButton failure handling (AUTH-05)", () => {
  it("shows the localized alert, re-enables the button and signs out once on an error result", async () => {
    signOutMock.mockResolvedValue({ data: null, error: { status: 500 } });
    renderButton();

    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button"));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["nav.logoutError"]);
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  it("disables the button while signOut is pending, then re-enables it after an error", async () => {
    let resolveSignOut: (value: unknown) => void = () => {};
    signOutMock.mockReturnValue(new Promise((resolve) => (resolveSignOut = resolve)));
    renderButton();

    const button = screen.getByRole("button") as HTMLButtonElement;
    fireEvent.click(button);

    await waitFor(() => expect(button.disabled).toBe(true));
    fireEvent.click(button);
    expect(signOutMock).toHaveBeenCalledTimes(1);

    resolveSignOut({ data: null, error: { status: 500 } });

    await waitFor(() => expect(button.disabled).toBe(false));
    expect((await screen.findByRole("alert")).textContent).toBe(en["nav.logoutError"]);
  });

  it("localizes the alert in vi", async () => {
    signOutMock.mockResolvedValue({ data: null, error: { status: 500 } });
    renderButton("vi");

    fireEvent.click(screen.getByRole("button"));

    expect((await screen.findByRole("alert")).textContent).toBe(vi_["nav.logoutError"]);
  });
});
