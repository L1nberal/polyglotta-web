// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flatten, loadCatalog } from "./helpers";

const refresh = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push }),
}));
vi.mock("@/features/study/study-api", () => ({
  fetchStudySettings: vi.fn(),
  saveStudySettings: vi.fn(),
  fetchDueCounts: vi.fn(),
  browserTimeZone: () => "UTC",
}));

import { StatusLine, StatusProvider } from "@/features/collections/StatusContext";
import { DueCountsProvider } from "@/features/study/DueCounts";
import { StudySettingsButton } from "@/features/study/StudySettingsButton";
import {
  fetchDueCounts,
  fetchStudySettings,
  saveStudySettings,
} from "@/features/study/study-api";
import {
  parseStepsInput,
  validateSettingsForm,
} from "@/features/study/settings-validation";

const fetchSettingsMock = fetchStudySettings as unknown as ReturnType<typeof vi.fn>;
const saveMock = saveStudySettings as unknown as ReturnType<typeof vi.fn>;
const dueMock = fetchDueCounts as unknown as ReturnType<typeof vi.fn>;
const en = flatten(loadCatalog("en"));

const COLLECTION_ID = "22222222-2222-4222-8222-222222222222";
const STORED = { newCardsPerDay: 20, maxReviewsPerDay: 200, learningSteps: "1m 10m" };

beforeEach(() => {
  fetchSettingsMock.mockResolvedValue({ ok: true, settings: STORED });
  saveMock.mockResolvedValue({ ok: true, settings: STORED });
  dueMock.mockResolvedValue({ ok: true, counts: { [COLLECTION_ID]: 3 } });
});

afterEach(() => {
  cleanup();
  fetchSettingsMock.mockReset();
  saveMock.mockReset();
  dueMock.mockReset();
  refresh.mockReset();
  push.mockReset();
});

function renderButton() {
  render(
    <NextIntlClientProvider locale="en" messages={loadCatalog("en")} timeZone="UTC">
      <StatusProvider>
        <DueCountsProvider>
          <StudySettingsButton collectionId={COLLECTION_ID} displayName="Travel" />
        </DueCountsProvider>
        <StatusLine />
      </StatusProvider>
    </NextIntlClientProvider>,
  );
}

function trigger() {
  return screen.getByRole("button", { name: en["study.settingsButton"]! });
}

async function openDialog() {
  renderButton();
  fireEvent.click(trigger());
  await screen.findByRole("dialog", { name: en["study.settings.title"]! });
  await waitFor(() => expect(newInput().value).toBe("20"));
}

function field(label: string) {
  return screen.getByLabelText(label) as HTMLInputElement;
}

const newInput = () => field(en["study.settings.newPerDay.label"]!);
const reviewsInput = () => field(en["study.settings.maxReviews.label"]!);
const stepsInput = () => field(en["study.settings.steps.label"]!);

function type(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: en["study.settings.save"]! }));
}

describe("study settings dialog (STUDY-04, D-13, D-15)", () => {
  it("opens from the Study settings button, fetches the settings and pre-fills the three fields", async () => {
    await openDialog();

    expect(fetchSettingsMock).toHaveBeenCalledTimes(1);
    expect(fetchSettingsMock).toHaveBeenCalledWith(COLLECTION_ID);
    expect(newInput().value).toBe("20");
    expect(reviewsInput().value).toBe("200");
    expect(stepsInput().value).toBe("1m 10m");
    expect(screen.getByText(en["study.settings.description"]!.replace("{collection}", "Travel"))).toBeTruthy();
  });

  it("always shows the steps warning and offers no restore-defaults, retention or reset control", async () => {
    await openDialog();

    expect(screen.getByText(en["study.settings.steps.warning"]!)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /default|retention|reset|restore/i })).toBeNull();
  });

  it("explains the learning steps with a worked example of every rating button", async () => {
    await openDialog();

    const summary = screen.getByText(en["study.settings.steps.howTitle"]!);
    expect(summary.tagName).toBe("SUMMARY");
    for (const key of ["howAgain", "howHard", "howGood", "howEasy", "howAfter"]) {
      expect(screen.getByText(en[`study.settings.steps.${key}`]!), key).toBeTruthy();
    }
  });

  it("saves the changed values with one PUT, closes, refreshes, announces, refetches the due line and returns focus", async () => {
    await openDialog();
    const dueCallsBefore = dueMock.mock.calls.length;

    type(newInput(), "10");
    save();

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock).toHaveBeenCalledWith(COLLECTION_ID, {
      newCardsPerDay: 10,
      maxReviewsPerDay: 200,
      learningSteps: "1m 10m",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe(en["study.settings.saved"]);
    await waitFor(() => expect(dueMock.mock.calls.length).toBe(dueCallsBefore + 1));
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it("returns focus to the Study settings button after Cancel, with no request", async () => {
    await openDialog();

    const cancel = screen
      .getAllByRole("button", { name: en["collections.cancel"]! })
      .find((button) => button.textContent === en["collections.cancel"]!)!;
    fireEvent.click(cancel);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saveMock).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it("starts every open from the stored values", async () => {
    await openDialog();
    type(newInput(), "5");

    const cancel = screen
      .getAllByRole("button", { name: en["collections.cancel"]! })
      .find((button) => button.textContent === en["collections.cancel"]!)!;
    fireEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(trigger());
    await screen.findByRole("dialog");
    await waitFor(() => expect(newInput().value).toBe("20"));
    expect(fetchSettingsMock).toHaveBeenCalledTimes(2);
  });
});

describe("client validation (nothing is sent until valid)", () => {
  it("shows the field error with aria-invalid, focuses the field and sends nothing for an empty new-cards field", async () => {
    await openDialog();
    type(newInput(), "");
    save();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["study.settings.errors.newInvalid"]);
    expect(newInput().getAttribute("aria-invalid")).toBe("true");
    expect(newInput().getAttribute("aria-describedby")).toContain(alert.id);
    await waitFor(() => expect(document.activeElement).toBe(newInput()));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(["201", "2.5", "1e2", "-1", " "])("refuses %j in new cards per day", async (value) => {
    await openDialog();
    type(newInput(), value);
    save();

    expect((await screen.findByRole("alert")).textContent).toBe(
      en["study.settings.errors.newInvalid"],
    );
    expect(saveMock).not.toHaveBeenCalled();
  });

  it("refuses 1001 in maximum reviews per day", async () => {
    await openDialog();
    type(reviewsInput(), "1001");
    save();

    expect((await screen.findByRole("alert")).textContent).toBe(
      en["study.settings.errors.reviewsInvalid"],
    );
    expect(reviewsInput().getAttribute("aria-invalid")).toBe("true");
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(["1x", "10m 1m", "1m 2m 3m 4m 5m", "2d", ""])(
    "refuses steps %j and keeps the valid number fields without an error",
    async (value) => {
      await openDialog();
      type(newInput(), "15");
      type(stepsInput(), value);
      save();

      const alerts = await screen.findAllByRole("alert");
      expect(alerts).toHaveLength(1);
      expect(alerts[0]!.textContent).toBe(en["study.settings.errors.stepsInvalid"]);
      expect(stepsInput().getAttribute("aria-invalid")).toBe("true");
      expect(newInput().getAttribute("aria-invalid")).toBeNull();
      expect(reviewsInput().getAttribute("aria-invalid")).toBeNull();
      expect(newInput().value).toBe("15");
      expect(reviewsInput().value).toBe("200");
      await waitFor(() => expect(document.activeElement).toBe(stepsInput()));
      expect(saveMock).not.toHaveBeenCalled();
    },
  );

  it("focuses new cards, the first invalid field, when new cards and steps are both invalid", async () => {
    await openDialog();
    type(newInput(), "abc");
    type(stepsInput(), "1x");
    save();

    expect(await screen.findAllByRole("alert")).toHaveLength(2);
    await waitFor(() => expect(document.activeElement).toBe(newInput()));
    expect(saveMock).not.toHaveBeenCalled();
  });

  it("trims the fields before validating and sending", async () => {
    await openDialog();
    type(newInput(), " 7 ");
    type(stepsInput(), "  5m 1h ");
    save();

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock).toHaveBeenCalledWith(COLLECTION_ID, {
      newCardsPerDay: 7,
      maxReviewsPerDay: 200,
      learningSteps: "5m 1h",
    });
  });
});

describe("validation module", () => {
  it("accepts the documented extremes", () => {
    expect(validateSettingsForm({ newCardsPerDay: "0", maxReviewsPerDay: "1000", learningSteps: "1m 1d" })).toEqual({
      ok: true,
      value: { newCardsPerDay: 0, maxReviewsPerDay: 1000, learningSteps: "1m 1d" },
    });
    expect(parseStepsInput("1m 10m 1h 1d")).toBe("1m 10m 1h 1d");
    expect(parseStepsInput("1440m")).toBe("1440m");
  });

  it.each(["1m  10m", "0m", "1441m", "1m 1m", "60m 1h", "1M", "m"])("rejects steps %j", (value) => {
    expect(parseStepsInput(value)).toBeNull();
  });
});

describe("loading and load failure", () => {
  it("shows the loading line with read-only fields and a disabled Save until the settings arrive", async () => {
    let resolve: (value: unknown) => void = () => {};
    fetchSettingsMock.mockReturnValue(new Promise((r) => (resolve = r)));
    renderButton();
    fireEvent.click(trigger());

    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain(en["study.settings.loading"]);
    expect(newInput().readOnly).toBe(true);
    expect(stepsInput().readOnly).toBe(true);
    expect(
      (screen.getByRole("button", { name: en["study.settings.save"]! }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await act(async () => {
      resolve({ ok: true, settings: STORED });
    });

    await waitFor(() => expect(newInput().value).toBe("20"));
    expect(newInput().readOnly).toBe(false);
    expect(
      (screen.getByRole("button", { name: en["study.settings.save"]! }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("shows loadError as an alert and keeps Save disabled when the load fails", async () => {
    fetchSettingsMock.mockResolvedValue({ ok: false, code: "INTERNAL_ERROR" });
    renderButton();
    fireEvent.click(trigger());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en["study.settings.loadError"]);
    expect(
      (screen.getByRole("button", { name: en["study.settings.save"]! }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(saveMock).not.toHaveBeenCalled();
  });
});

describe("server errors and the overlay contract", () => {
  it.each([
    ["COLLECTION_INVALID_INPUT", "collections.cards.form.errors.invalid"],
    ["COLLECTION_NOT_FOUND", "collections.errors.notFound"],
    ["COLLECTION_RATE_LIMITED", "collections.errors.rateLimited"],
    ["NETWORK_ERROR", "study.errors.network"],
    ["SOMETHING_ELSE", "study.errors.generic"],
  ])("maps %s to catalog copy in an alert, keeps the typed values and the dialog open", async (code, key) => {
    saveMock.mockResolvedValue({ ok: false, code });
    await openDialog();
    type(newInput(), "12");
    save();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(en[key]);
    expect(newInput().value).toBe("12");
    expect(reviewsInput().value).toBe("200");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    // The page behind the modal dialog is aria-hidden, hence hidden: true.
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(newInput()));
  });

  it("never renders raw server text", async () => {
    saveMock.mockResolvedValue({ ok: false, code: "SECRET_DETAIL" });
    await openDialog();
    save();

    await screen.findByRole("alert");
    expect(document.body.textContent).not.toContain("SECRET_DETAIL");
  });

  it("while the PUT is pending: submit reads Please wait, Cancel and close are disabled, Escape does not close", async () => {
    let resolve: (value: unknown) => void = () => {};
    saveMock.mockReturnValue(new Promise((r) => (resolve = r)));
    await openDialog();
    save();

    const pending = await screen.findByRole("button", { name: en["auth.pending"]! });
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    for (const button of screen.getAllByRole("button", { name: en["collections.cancel"]! })) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(newInput().readOnly).toBe(true);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();

    await act(async () => {
      resolve({ ok: false, code: "NETWORK_ERROR" });
    });
    expect(
      (screen.getByRole("button", { name: en["study.settings.save"]! }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("ignores a second submit while the first is in flight", async () => {
    let resolve: (value: unknown) => void = () => {};
    saveMock.mockReturnValue(new Promise((r) => (resolve = r)));
    await openDialog();
    const form = newInput().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(saveMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve({ ok: true, settings: STORED });
    });
  });
});
