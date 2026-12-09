import { API_URL } from "@/features/analysis/analysis-api";

/** Formats the export route can build (D-03). */
export type ExportFormat = "csv" | "xlsx" | "pdf" | "apkg";

/** A download either saved a file or failed with a stable code for the caller to localize. */
export type DownloadOutcome = { ok: true } | { ok: false; code: string };

/** A PDF or deck is built on demand; allow for it but never leave a menu spinning forever. */
export const EXPORT_TIMEOUT_MS = 60_000;

const FILE_EXTENSION: Record<ExportFormat, string> = {
  csv: "csv",
  xlsx: "xlsx",
  pdf: "pdf",
  apkg: "apkg",
};

/** Characters a browser would treat as a path or control character in a download name. */
const UNSAFE_NAME_CHARS = /[\u0000-\u001f\u007f/\\]/g;

function cleanName(name: string): string {
  return name.replace(UNSAFE_NAME_CHARS, "").trim();
}

/**
 * The file name the server chose, from Content-Disposition: the RFC 5987
 * filename* (UTF-8, percent-encoded) first, then the quoted or plain filename,
 * then `fallback`. Malformed percent-encoding is not an error, it only skips to
 * the next form.
 */
export function fileNameFromDisposition(header: string | null | undefined, fallback: string): string {
  if (header) {
    const extended = /filename\*\s*=\s*(?:utf-8|UTF-8)?'[^']*'([^;]+)/i.exec(header);

    if (extended?.[1]) {
      try {
        const decoded = cleanName(decodeURIComponent(extended[1].trim()));

        if (decoded) return decoded;
      } catch {
        // Malformed escape: fall through to the plain filename.
      }
    }

    const quoted = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i.exec(header);
    const plain = quoted ? null : /filename\s*=\s*([^;\s]+)/i.exec(header);
    const raw = quoted ? quoted[1]!.replace(/\\(.)/g, "$1") : plain?.[1];
    const name = raw ? cleanName(raw) : "";

    if (name) return name;
  }

  return fallback;
}

type ErrorBody = { error?: unknown } | null;

/**
 * How long a download's object URL stays alive after the click. A browser
 * resolves the blob URL asynchronously once the anchor is clicked, so revoking
 * it in the same tick can lose the file (WR-02). It is revoked after this delay.
 */
export const OBJECT_URL_REVOKE_DELAY_MS = 10_000;

/**
 * Hands a blob to the browser as a download through a temporary anchor. The
 * anchor is removed at once; the object URL is revoked after
 * OBJECT_URL_REVOKE_DELAY_MS, or at once when the anchor step itself throws
 * (nothing was handed over, so nothing needs the URL).
 */
function saveBlob(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  let anchor: HTMLAnchorElement | null = null;

  try {
    anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.rel = "noopener";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } catch (error) {
    anchor?.remove();
    URL.revokeObjectURL(objectUrl);

    throw error;
  }

  setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_REVOKE_DELAY_MS);
}

/**
 * GETs a file from the API with the session cookie and saves it under the name
 * the server sent. Sets no request headers (a GET has no body to describe). A
 * non-ok answer is never saved: its JSON error code is returned instead. Never
 * throws: every failure is a stable code, the server text is never shown (T-03-19).
 */
export async function downloadFrom(url: string, fallbackName: string): Promise<DownloadOutcome> {
  try {
    const response = await fetch(url, {
      method: "GET",
      credentials: "include",
      signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as ErrorBody;

      return { ok: false, code: typeof body?.error === "string" ? body.error : "INTERNAL_ERROR" };
    }

    const blob = await response.blob();

    saveBlob(blob, fileNameFromDisposition(response.headers.get("Content-Disposition"), fallbackName));

    return { ok: true };
  } catch {
    return { ok: false, code: "NETWORK_ERROR" };
  }
}

/** GET /api/collections/:id/export?format=...: saves the collection as a file of that format. */
export function downloadExport(collectionId: string, format: ExportFormat): Promise<DownloadOutcome> {
  return downloadFrom(
    `${API_URL}/api/collections/${encodeURIComponent(collectionId)}/export?format=${format}`,
    `collection.${FILE_EXTENSION[format]}`,
  );
}

/** The blank import file a learner can fill in (D-13). */
export type TemplateFormat = "csv" | "xlsx";

/** GET /api/collections/import/template?format=...: saves the blank import template. */
export function downloadTemplate(format: TemplateFormat): Promise<DownloadOutcome> {
  return downloadFrom(
    `${API_URL}/api/collections/import/template?format=${format}`,
    `polyglot-import-template.${format}`,
  );
}

/** An owned collection, or a new one by name (D-14). */
export type ImportTargetInput =
  | { kind: "existing"; collectionId: string }
  | { kind: "new"; name: string };

/** One row the file could not import: a field and a fixed reason code, never cell text. */
export type ImportRowIssue = { row: number; field: string; code: string };

/** Mirrors the preview body of POST /api/collections/import/preview (08-04 contract). */
export type ImportReport = {
  summary: {
    total: number;
    toAdd: number;
    duplicates: number;
    invalid: number;
    overCapacity: number;
  };
  lists: {
    toAdd: { row: number; word: string }[];
    duplicates: { row: number; word: string; kind: "file" | "existing" }[];
    invalid: ImportRowIssue[];
    overCapacity: { row: number; word: string }[];
  };
};

/** The confirm body: the same report plus what was written; collectionId is null when nothing was. */
export type ImportResult = ImportReport & { added: number; collectionId: string | null };

export type PreviewOutcome = { ok: true; report: ImportReport } | { ok: false; code: string };

export type ConfirmOutcome = { ok: true; result: ImportResult } | { ok: false; code: string };

/** A parse of a CSV or workbook is quick, but a 1,000-row confirm writes in one transaction. */
export const IMPORT_TIMEOUT_MS = 60_000;

/** Header the API's upload guard requires; a custom header forces a CORS preflight (T-08-70). */
const UPLOAD_HEADER = "X-Polyglot-Upload";

type UploadBody = (Partial<ImportResult> & { ok?: unknown; error?: unknown }) | null;

type UploadResult = { ok: true; body: NonNullable<UploadBody> } | { ok: false; code: string };

/**
 * POSTs a file and one target (collectionId or newName, never both) as
 * multipart FormData with the session cookie. No content type is set: the
 * browser writes the multipart boundary itself. Never throws; a refusal is the
 * server's JSON code (a bare 413 from a proxy is IMPORT_FILE_TOO_LARGE).
 */
async function upload(path: string, file: File, target: ImportTargetInput): Promise<UploadResult> {
  const form = new FormData();

  form.append("file", file);

  if (target.kind === "existing") {
    form.append("collectionId", target.collectionId);
  } else {
    form.append("newName", target.name);
  }

  try {
    const response = await fetch(`${API_URL}/api/collections${path}`, {
      method: "POST",
      credentials: "include",
      headers: { [UPLOAD_HEADER]: "1" },
      body: form,
      signal: AbortSignal.timeout(IMPORT_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as UploadBody;

    if (!response.ok || body?.ok !== true) {
      if (typeof body?.error === "string") return { ok: false, code: body.error };

      return { ok: false, code: response.status === 413 ? "IMPORT_FILE_TOO_LARGE" : "INTERNAL_ERROR" };
    }

    return { ok: true, body };
  } catch {
    return { ok: false, code: "NETWORK_ERROR" };
  }
}

function reportOf(body: NonNullable<UploadBody>): ImportReport | null {
  if (!body.summary || !body.lists) return null;

  return { summary: body.summary, lists: body.lists };
}

/** POST /api/collections/import/preview: counts and per-row reasons, nothing is written. */
export async function previewImport(file: File, target: ImportTargetInput): Promise<PreviewOutcome> {
  const outcome = await upload("/import/preview", file, target);

  if (!outcome.ok) return outcome;

  const report = reportOf(outcome.body);

  return report ? { ok: true, report } : { ok: false, code: "INTERNAL_ERROR" };
}

/** POST /api/collections/import: writes the valid, non-duplicate rows and returns what was added. */
export async function confirmImport(file: File, target: ImportTargetInput): Promise<ConfirmOutcome> {
  const outcome = await upload("/import", file, target);

  if (!outcome.ok) return outcome;

  const report = reportOf(outcome.body);

  if (!report || typeof outcome.body.added !== "number") {
    return { ok: false, code: "INTERNAL_ERROR" };
  }

  return {
    ok: true,
    result: { ...report, added: outcome.body.added, collectionId: outcome.body.collectionId ?? null },
  };
}
