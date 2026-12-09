import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchStudySettings, saveStudySettings } from "@/features/study/study-api";

/**
 * STUDY-04 / 04-REVIEW CR-01 — the settings client against the response shape the
 * API really sends (`{ ok: true, settings: {...} }`, see studyController.ts and
 * apps/api/tests/study-settings.test.ts). The dialog tests mock this module, so
 * this file is the only place the client parser meets the server contract.
 */

const fetchMock = vi.fn();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function stub(response: Response) {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => response);
}

const settings = { newCardsPerDay: 15, maxReviewsPerDay: 150, learningSteps: "5m 30m" };

describe("fetchStudySettings", () => {
  it("returns the settings from the API's 200 body", async () => {
    stub(new Response(JSON.stringify({ ok: true, settings }), { status: 200 }));

    await expect(fetchStudySettings("c1")).resolves.toEqual({ ok: true, settings });
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/api\/collections\/c1\/study\/settings$/);
  });

  it("maps a 404 to the API error code", async () => {
    stub(new Response(JSON.stringify({ ok: false, error: "COLLECTION_NOT_FOUND" }), { status: 404 }));

    await expect(fetchStudySettings("c1")).resolves.toEqual({
      ok: false,
      code: "COLLECTION_NOT_FOUND",
    });
  });
});

describe("saveStudySettings", () => {
  it("PUTs the three settings and returns the saved values from the 200 body", async () => {
    stub(new Response(JSON.stringify({ ok: true, settings }), { status: 200 }));

    await expect(saveStudySettings("c1", settings)).resolves.toEqual({ ok: true, settings });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual(settings);
  });
});
