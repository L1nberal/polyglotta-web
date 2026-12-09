import { COLLECTION_NAME_MAX } from "@/features/collections/CollectionNameDialog";
import { importErrorKey } from "./transfer-errors";
import type { ImportReport, ImportResult, ImportTargetInput } from "./transfer-api";

/** The browser pre-check mirrors the server limit; the server stays the authority (T-08-52). */
export const IMPORT_MAX_BYTES = 2_097_152;

/** Where an error is shown: under the file control, under the name input, or as the form alert. */
export type ImportErrorPlace = "file" | "name" | "form";

/** `messageKey` is relative to the `collections` message namespace; server text never lands here. */
export type ImportFlowError = { messageKey: string; where: ImportErrorPlace };

export type ImportTargetMode = "existing" | "new";

export type ImportFlowState = {
  /** Fixed order: choose, preview, done. */
  step: "choose" | "preview" | "done";
  file: File | null;
  targetMode: ImportTargetMode;
  /** The collection chosen while the target mode is "existing"; kept when switching to "new". */
  collectionId: string;
  /** The typed name while the target mode is "new"; kept when switching back. */
  newName: string;
  pending: "preview" | "confirm" | null;
  report: ImportReport | null;
  result: ImportResult | null;
  error: ImportFlowError | null;
};

export type ImportFlowAction =
  | { type: "fileChosen"; file: File | null }
  | { type: "targetModeChanged"; mode: ImportTargetMode }
  | { type: "collectionChanged"; collectionId: string }
  | { type: "nameChanged"; name: string }
  | { type: "previewStarted" }
  | { type: "previewSucceeded"; report: ImportReport }
  | { type: "confirmStarted" }
  | { type: "confirmSucceeded"; result: ImportResult }
  | { type: "failed"; error: ImportFlowError }
  | { type: "back" }
  | { type: "reset"; collectionId: string };

/** Every open starts here: no file, an existing collection, the default one selected. */
export function initialImportFlow(collectionId: string): ImportFlowState {
  return {
    step: "choose",
    file: null,
    targetMode: "existing",
    collectionId,
    newName: "",
    pending: null,
    report: null,
    result: null,
    error: null,
  };
}

export function importFlowReducer(state: ImportFlowState, action: ImportFlowAction): ImportFlowState {
  switch (action.type) {
    case "fileChosen":
      // A new file voids any earlier preview and its file error.
      return {
        ...state,
        file: action.file,
        report: null,
        error: state.error?.where === "file" ? null : state.error,
      };
    case "targetModeChanged":
      return { ...state, targetMode: action.mode, error: state.error?.where === "name" ? null : state.error };
    case "collectionChanged":
      return { ...state, collectionId: action.collectionId };
    case "nameChanged":
      return { ...state, newName: action.name };
    case "previewStarted":
      return { ...state, pending: "preview", error: null };
    case "previewSucceeded":
      return { ...state, step: "preview", pending: null, report: action.report, error: null };
    case "confirmStarted":
      return { ...state, pending: "confirm", error: null };
    case "confirmSucceeded":
      return { ...state, step: "done", pending: null, result: action.result, error: null };
    case "failed":
      // The step and everything typed or chosen stay as they were.
      return { ...state, pending: null, error: action.error };
    case "back":
      return { ...state, step: "choose", report: null, error: null };
    case "reset":
      return initialImportFlow(action.collectionId);
  }
}

/** The target the server receives, from what the learner chose; a new name is trimmed. */
export function targetOf(state: ImportFlowState): ImportTargetInput {
  return state.targetMode === "existing"
    ? { kind: "existing", collectionId: state.collectionId }
    : { kind: "new", name: state.newName.trim() };
}

/**
 * Convenience checks before any request (D-10): no file, a file over 2 MB, a
 * name not ending .csv or .xlsx, a blank or over-long new name. A refusal
 * sends nothing; the same sentences already exist in the catalogs.
 */
export function precheck(state: ImportFlowState): ImportFlowError | null {
  const { file } = state;

  if (!file) return { messageKey: "transfer.errors.fileRequired", where: "file" };

  if (file.size > IMPORT_MAX_BYTES) return { messageKey: "transfer.errors.fileTooLarge", where: "file" };

  if (!/\.(csv|xlsx)$/i.test(file.name)) return { messageKey: "transfer.errors.fileInvalid", where: "file" };

  if (state.targetMode === "new") {
    const length = state.newName.trim().length;

    if (length === 0) return { messageKey: "name.errors.required", where: "name" };

    if (length > COLLECTION_NAME_MAX) return { messageKey: "name.errors.tooLong", where: "name" };
  }

  return null;
}

const FILE_CODES = new Set([
  "IMPORT_FILE_REQUIRED",
  "IMPORT_FILE_TOO_LARGE",
  "IMPORT_FILE_INVALID",
  "IMPORT_ENCODING_UNSUPPORTED",
  "IMPORT_MISSING_WORD_COLUMN",
  "IMPORT_TOO_MANY_ROWS",
  "IMPORT_NO_ROWS",
]);

const NAME_CODES = new Set([
  "COLLECTION_NAME_TAKEN",
  "COLLECTION_LIMIT_REACHED",
  "COLLECTION_INVALID_INPUT",
]);

/**
 * Routes a refusal code from the preview request to catalog copy and its place:
 * file problems under the file control, name problems under the name input
 * (new collection only), everything else as the form alert.
 */
export function routePreviewError(code: string, targetMode: ImportTargetMode): ImportFlowError {
  const messageKey = importErrorKey(code);

  if (FILE_CODES.has(code)) return { messageKey, where: "file" };

  if (NAME_CODES.has(code) && targetMode === "new") return { messageKey, where: "name" };

  return { messageKey, where: "form" };
}

/** A failed confirm always reads as the form alert; the learner decides between retry and Back. */
export function routeConfirmError(code: string): ImportFlowError {
  return { messageKey: importErrorKey(code), where: "form" };
}
