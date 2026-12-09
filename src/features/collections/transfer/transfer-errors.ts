import { collectionErrorKey } from "@/features/collections/collection-errors";

/**
 * Maps an export failure code to a key under the `collections` message
 * namespace. The UI only ever renders catalog copy for a code, never server
 * text (T-03-19); an unknown code falls through to the generic export message.
 */
export function exportErrorKey(code: string): string {
  switch (code) {
    case "EXPORT_RATE_LIMITED":
      return "transfer.errors.exportRateLimited";
    case "EXPORT_BUSY":
      return "transfer.errors.exportBusy";
    case "COLLECTION_NOT_FOUND":
      return "errors.notFound";
    case "NETWORK_ERROR":
      return "errors.network";
    default:
      return "transfer.errors.exportFailed";
  }
}

/**
 * Maps an import failure code to a key under the `collections` message
 * namespace. COLLECTION_* and NETWORK_ERROR share the collection copy; every
 * IMPORT_* code has its own line; anything else is the generic import message.
 */
export function importErrorKey(code: string): string {
  switch (code) {
    case "IMPORT_FILE_REQUIRED":
      return "transfer.errors.fileRequired";
    case "IMPORT_FILE_TOO_LARGE":
      return "transfer.errors.fileTooLarge";
    case "IMPORT_FILE_INVALID":
      return "transfer.errors.fileInvalid";
    case "IMPORT_ENCODING_UNSUPPORTED":
      return "transfer.errors.encoding";
    case "IMPORT_MISSING_WORD_COLUMN":
      return "transfer.errors.missingWordColumn";
    case "IMPORT_TOO_MANY_ROWS":
      return "transfer.errors.tooManyRows";
    case "IMPORT_NO_ROWS":
      return "transfer.errors.noRows";
    case "IMPORT_TARGET_INVALID":
      return "transfer.errors.targetInvalid";
    case "IMPORT_FORBIDDEN_ORIGIN":
      return "transfer.errors.forbidden";
    case "IMPORT_RATE_LIMITED":
      return "transfer.errors.importRateLimited";
    default:
      return code.startsWith("COLLECTION_") || code === "NETWORK_ERROR"
        ? collectionErrorKey(code)
        : "transfer.errors.importFailed";
  }
}

/** Maps a row-issue code from the import report to the reason shown beside its row. */
export function rowIssueKey(code: string): string {
  switch (code) {
    case "REQUIRED":
      return "transfer.import.issues.required";
    case "TOO_LONG":
      return "transfer.import.issues.tooLong";
    case "INVALID_CELL":
      return "transfer.import.issues.invalidCell";
    default:
      return "transfer.import.issues.invalidValue";
  }
}
