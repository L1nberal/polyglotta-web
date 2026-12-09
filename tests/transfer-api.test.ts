// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flatten, loadCatalog } from "./helpers";
import {
  OBJECT_URL_REVOKE_DELAY_MS,
  confirmImport,
  downloadExport,
  downloadTemplate,
  fileNameFromDisposition,
  previewImport,
} from "@/features/collections/transfer/transfer-api";
import {
  exportErrorKey,
  importErrorKey,
  rowIssueKey,
} from "@/features/collections/transfer/transfer-errors";

const COLLECTION_ID = "22222222-2222-4222-8222-222222222222";

const fetchMock = vi.fn();
const createObjectURL = vi.fn(() => "blob:polyglot-test");
const revokeObjectURL = vi.fn();
let clicked: { download: string; href: string }[] = [];

beforeEach(() => {
  fetchMock.mockReset();
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  clicked = [];
  vi.stubGlobal("fetch", fetchMock);
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push({ download: this.download, href: this.href });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fileResponse(disposition: string | null, body = "word\nchợ\n") {
  return new Response(body, {
    status: 200,
    headers: disposition ? { "Content-Disposition": disposition } : {},
  });
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

type FetchInit = {
  method?: string;
  credentials?: string;
  headers?: Record<string, string> | Headers;
  body?: unknown;
  signal?: AbortSignal;
};

function lastCall(): { url: string; init: FetchInit } {
  const call = fetchMock.mock.calls.at(-1) as [string, FetchInit];

  return { url: String(call[0]), init: call[1] };
}

function headerNames(init: FetchInit): string[] {
  if (!init.headers) return [];
  if (init.headers instanceof Headers) return [...init.headers.keys()].map((k) => k.toLowerCase());

  return Object.keys(init.headers).map((k) => k.toLowerCase());
}

describe("fileNameFromDisposition", () => {
  const FALLBACK = "collection.csv";

  it("decodes filename* with Vietnamese characters in preference to the quoted name", () => {
    expect(
      fileNameFromDisposition(
        `attachment; filename="tu-vung.csv"; filename*=UTF-8''T%E1%BB%AB%20v%E1%BB%B1ng.csv`,
        FALLBACK,
      ),
    ).toBe("Từ vựng.csv");
  });

  it("uses the quoted filename when there is no filename*", () => {
    expect(fileNameFromDisposition('attachment; filename="Travel words.xlsx"', FALLBACK)).toBe(
      "Travel words.xlsx",
    );
  });

  it("uses the fallback when the header is missing or has no name", () => {
    expect(fileNameFromDisposition(null, FALLBACK)).toBe(FALLBACK);
    expect(fileNameFromDisposition("attachment", FALLBACK)).toBe(FALLBACK);
  });

  it("falls back to the quoted name when the percent-encoding is malformed", () => {
    expect(
      fileNameFromDisposition(`attachment; filename="plain.csv"; filename*=UTF-8''bad%E1%ZZ.csv`, FALLBACK),
    ).toBe("plain.csv");
  });

  it("never returns a path", () => {
    const name = fileNameFromDisposition('attachment; filename="../../etc/passwd"', FALLBACK);

    expect(name).not.toContain("/");
    expect(name).not.toContain("\\");
  });
});

describe("object URL lifetime (WR-02)", () => {
  // Fake only the timers the revoke uses: fetch and AbortSignal.timeout keep working.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  it("removes the anchor at once and revokes the URL only after the delay, for an export", async () => {
    fetchMock.mockResolvedValue(fileResponse(null));

    expect(await downloadExport(COLLECTION_ID, "csv")).toEqual({ ok: true });
    expect(document.querySelector("a[download]")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(OBJECT_URL_REVOKE_DELAY_MS - 1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:polyglot-test");
  });

  it("does the same for a template", async () => {
    fetchMock.mockResolvedValue(fileResponse(null));

    expect(await downloadTemplate("csv")).toEqual({ ok: true });
    expect(document.querySelector("a[download]")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(OBJECT_URL_REVOKE_DELAY_MS - 1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:polyglot-test");
  });

  it("revokes at once, and leaves no anchor, when the click throws", async () => {
    fetchMock.mockResolvedValue(fileResponse(null));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementationOnce(() => {
      throw new Error("blocked");
    });

    expect(await downloadExport(COLLECTION_ID, "csv")).toEqual({
      ok: false,
      code: "NETWORK_ERROR",
    });
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:polyglot-test");
    expect(document.querySelector("a[download]")).toBeNull();

    vi.advanceTimersByTime(OBJECT_URL_REVOKE_DELAY_MS);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});

describe("downloadExport", () => {
  it("saves the file under the name from the header and returns ok", async () => {
    fetchMock.mockResolvedValue(
      fileResponse(`attachment; filename="x.csv"; filename*=UTF-8''T%E1%BB%AB%20v%E1%BB%B1ng.csv`),
    );

    const outcome = await downloadExport(COLLECTION_ID, "csv");
    const { url, init } = lastCall();

    expect(outcome).toEqual({ ok: true });
    expect(url).toMatch(new RegExp(`/api/collections/${COLLECTION_ID}/export\\?format=csv$`));
    expect(clicked).toHaveLength(1);
    expect(clicked[0]!.download).toBe("Từ vựng.csv");
    expect(clicked[0]!.href).toBe("blob:polyglot-test");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("include");
    expect(headerNames(init)).not.toContain("content-type");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses collection.FORMAT when the server sent no name", async () => {
    fetchMock.mockResolvedValue(fileResponse(null));

    await downloadExport(COLLECTION_ID, "apkg");

    expect(clicked[0]!.download).toBe("collection.apkg");
  });

  it("returns the server code on a 429 and saves nothing", async () => {
    fetchMock.mockResolvedValue(json(429, { ok: false, error: "EXPORT_RATE_LIMITED" }));

    expect(await downloadExport(COLLECTION_ID, "pdf")).toEqual({
      ok: false,
      code: "EXPORT_RATE_LIMITED",
    });
    expect(clicked).toHaveLength(0);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("answers INTERNAL_ERROR for a failure with no JSON code and saves nothing", async () => {
    fetchMock.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));

    expect(await downloadExport(COLLECTION_ID, "xlsx")).toEqual({
      ok: false,
      code: "INTERNAL_ERROR",
    });
    expect(clicked).toHaveLength(0);
  });

  it("returns NETWORK_ERROR when the request throws", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    expect(await downloadExport(COLLECTION_ID, "csv")).toEqual({
      ok: false,
      code: "NETWORK_ERROR",
    });
  });

  it("encodes the collection id in the URL", async () => {
    fetchMock.mockResolvedValue(fileResponse(null));

    await downloadExport("a/b?c", "csv");

    expect(lastCall().url).toContain("/api/collections/a%2Fb%3Fc/export?format=csv");
  });
});

describe("downloadTemplate", () => {
  it.each(["csv", "xlsx"] as const)("requests the %s template and names it by default", async (format) => {
    fetchMock.mockResolvedValue(fileResponse(null));

    expect(await downloadTemplate(format)).toEqual({ ok: true });
    expect(lastCall().url).toMatch(
      new RegExp(`/api/collections/import/template\\?format=${format}$`),
    );
    expect(clicked[0]!.download).toBe(`polyglot-import-template.${format}`);
    expect(lastCall().init.credentials).toBe("include");
  });
});

const REPORT = {
  summary: { total: 3, toAdd: 2, duplicates: 1, invalid: 0, overCapacity: 0 },
  lists: {
    toAdd: [
      { row: 2, word: "chợ" },
      { row: 3, word: "đường" },
    ],
    duplicates: [{ row: 4, word: "chợ", kind: "file" }],
    invalid: [],
    overCapacity: [],
  },
};

function csvFile() {
  return new File(["word\nchợ\n"], "words.csv", { type: "text/csv" });
}

describe("previewImport", () => {
  it("uploads the file and collectionId as FormData with the upload guard header", async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true, ...REPORT }));
    const file = csvFile();

    const outcome = await previewImport(file, { kind: "existing", collectionId: COLLECTION_ID });
    const { url, init } = lastCall();
    const body = init.body as FormData;

    expect(outcome).toEqual({ ok: true, report: REPORT });
    expect(url).toMatch(/\/api\/collections\/import\/preview$/);
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.headers).toEqual({ "X-Polyglot-Upload": "1" });
    expect(headerNames(init)).not.toContain("content-type");
    expect(body).toBeInstanceOf(FormData);
    expect((body.get("file") as File).name).toBe("words.csv");
    expect(body.get("collectionId")).toBe(COLLECTION_ID);
    expect(body.has("newName")).toBe(false);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends newName instead of collectionId for a new collection", async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true, ...REPORT }));

    await previewImport(csvFile(), { kind: "new", name: "Từ vựng" });
    const body = lastCall().init.body as FormData;

    expect(body.get("newName")).toBe("Từ vựng");
    expect(body.has("collectionId")).toBe(false);
  });

  it("returns the server code when the preview is refused", async () => {
    fetchMock.mockResolvedValue(json(400, { ok: false, error: "IMPORT_MISSING_WORD_COLUMN" }));

    expect(
      await previewImport(csvFile(), { kind: "existing", collectionId: COLLECTION_ID }),
    ).toEqual({ ok: false, code: "IMPORT_MISSING_WORD_COLUMN" });
  });

  it("treats a 200 without a report as a failure", async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));

    expect(
      await previewImport(csvFile(), { kind: "existing", collectionId: COLLECTION_ID }),
    ).toEqual({ ok: false, code: "INTERNAL_ERROR" });
  });

  it("returns NETWORK_ERROR when the request throws", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    expect(
      await previewImport(csvFile(), { kind: "existing", collectionId: COLLECTION_ID }),
    ).toEqual({ ok: false, code: "NETWORK_ERROR" });
  });
});

describe("confirmImport", () => {
  it("posts to the confirm route and returns the result with added and collectionId", async () => {
    fetchMock.mockResolvedValue(
      json(200, { ok: true, ...REPORT, added: 2, collectionId: COLLECTION_ID }),
    );

    const outcome = await confirmImport(csvFile(), { kind: "new", name: "Travel" });
    const { url, init } = lastCall();

    expect(outcome).toEqual({
      ok: true,
      result: { ...REPORT, added: 2, collectionId: COLLECTION_ID },
    });
    expect(url).toMatch(/\/api\/collections\/import$/);
    expect(init.headers).toEqual({ "X-Polyglot-Upload": "1" });
    expect(headerNames(init)).not.toContain("content-type");
    expect(init.credentials).toBe("include");
  });

  it("maps a 413 answer to IMPORT_FILE_TOO_LARGE even without a JSON body", async () => {
    fetchMock.mockResolvedValue(new Response("Payload Too Large", { status: 413 }));

    expect(await confirmImport(csvFile(), { kind: "new", name: "Travel" })).toEqual({
      ok: false,
      code: "IMPORT_FILE_TOO_LARGE",
    });
  });

  it("keeps the server's own code on a 413 JSON answer", async () => {
    fetchMock.mockResolvedValue(json(413, { ok: false, error: "IMPORT_FILE_TOO_LARGE" }));

    expect(await confirmImport(csvFile(), { kind: "new", name: "Travel" })).toEqual({
      ok: false,
      code: "IMPORT_FILE_TOO_LARGE",
    });
  });

  it("returns NETWORK_ERROR when the request throws", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    expect(await confirmImport(csvFile(), { kind: "new", name: "Travel" })).toEqual({
      ok: false,
      code: "NETWORK_ERROR",
    });
  });

  it("answers INTERNAL_ERROR for an unreadable failure body", async () => {
    fetchMock.mockResolvedValue(new Response("boom", { status: 500 }));

    expect(await confirmImport(csvFile(), { kind: "new", name: "Travel" })).toEqual({
      ok: false,
      code: "INTERNAL_ERROR",
    });
  });
});

describe("importErrorKey and rowIssueKey", () => {
  const keys = flatten(
    (loadCatalog("en") as unknown as { collections: Record<string, never> }).collections,
  );

  const IMPORT_KEYS: Record<string, string> = {
    IMPORT_FILE_REQUIRED: "transfer.errors.fileRequired",
    IMPORT_FILE_TOO_LARGE: "transfer.errors.fileTooLarge",
    IMPORT_FILE_INVALID: "transfer.errors.fileInvalid",
    IMPORT_ENCODING_UNSUPPORTED: "transfer.errors.encoding",
    IMPORT_MISSING_WORD_COLUMN: "transfer.errors.missingWordColumn",
    IMPORT_TOO_MANY_ROWS: "transfer.errors.tooManyRows",
    IMPORT_NO_ROWS: "transfer.errors.noRows",
    IMPORT_TARGET_INVALID: "transfer.errors.targetInvalid",
    IMPORT_FORBIDDEN_ORIGIN: "transfer.errors.forbidden",
    IMPORT_RATE_LIMITED: "transfer.errors.importRateLimited",
  };

  it("maps every IMPORT_* code to its own transfer.errors key", () => {
    for (const [code, key] of Object.entries(IMPORT_KEYS)) {
      expect(importErrorKey(code), code).toBe(key);
    }

    expect(new Set(Object.values(IMPORT_KEYS)).size).toBe(Object.keys(IMPORT_KEYS).length);
  });

  it("sends COLLECTION_* and NETWORK_ERROR through the collection copy", () => {
    expect(importErrorKey("COLLECTION_NOT_FOUND")).toBe("errors.notFound");
    expect(importErrorKey("COLLECTION_NAME_TAKEN")).toBe("errors.nameTaken");
    expect(importErrorKey("COLLECTION_LIMIT_REACHED")).toBe("errors.limitReached");
    expect(importErrorKey("COLLECTION_INVALID_INPUT")).toBe("errors.nameInvalid");
    expect(importErrorKey("NETWORK_ERROR")).toBe("errors.network");
  });

  it("maps anything else to transfer.errors.importFailed", () => {
    expect(importErrorKey("INTERNAL_ERROR")).toBe("transfer.errors.importFailed");
    expect(importErrorKey("UNAUTHORIZED")).toBe("transfer.errors.importFailed");
    expect(importErrorKey("")).toBe("transfer.errors.importFailed");
  });

  it("maps the four row-issue codes", () => {
    expect(rowIssueKey("REQUIRED")).toBe("transfer.import.issues.required");
    expect(rowIssueKey("TOO_LONG")).toBe("transfer.import.issues.tooLong");
    expect(rowIssueKey("INVALID_VALUE")).toBe("transfer.import.issues.invalidValue");
    expect(rowIssueKey("INVALID_CELL")).toBe("transfer.import.issues.invalidCell");
  });

  it("returns only keys that exist in the en catalog", () => {
    const codes = [
      ...Object.keys(IMPORT_KEYS),
      "COLLECTION_NOT_FOUND",
      "COLLECTION_NAME_TAKEN",
      "COLLECTION_LIMIT_REACHED",
      "COLLECTION_INVALID_INPUT",
      "NETWORK_ERROR",
      "INTERNAL_ERROR",
      "SOMETHING_ELSE",
    ];

    for (const code of codes) {
      expect(keys[importErrorKey(code)], `import ${code}`).toBeTruthy();
      expect(keys[exportErrorKey(code)], `export ${code}`).toBeTruthy();
    }

    for (const code of ["REQUIRED", "TOO_LONG", "INVALID_VALUE", "INVALID_CELL", "OTHER"]) {
      expect(keys[rowIssueKey(code)], `row ${code}`).toBeTruthy();
    }

    for (const field of ["word", "lemma", "phonetic", "pos", "level", "meaning", "example"]) {
      expect(keys[`transfer.import.fields.${field}`], field).toBeTruthy();
    }
  });
});
