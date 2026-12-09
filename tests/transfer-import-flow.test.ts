import { describe, expect, it } from "vitest";
import {
  IMPORT_MAX_BYTES,
  importFlowReducer,
  initialImportFlow,
  precheck,
  routeConfirmError,
  routePreviewError,
  targetOf,
} from "@/features/collections/transfer/importFlow";
import type { ImportFlowState } from "@/features/collections/transfer/importFlow";
import type { ImportReport } from "@/features/collections/transfer/transfer-api";

const report: ImportReport = {
  summary: { total: 1, toAdd: 1, duplicates: 0, invalid: 0, overCapacity: 0 },
  lists: { toAdd: [{ row: 2, word: "a" }], duplicates: [], invalid: [], overCapacity: [] },
};

const file = (name = "w.csv", size = 10) => {
  const value = new File(["x"], name);

  Object.defineProperty(value, "size", { value: size });

  return value;
};

function withFile(state: ImportFlowState, chosen = file()): ImportFlowState {
  return importFlowReducer(state, { type: "fileChosen", file: chosen });
}

describe("importFlowReducer (D-13, D-16)", () => {
  it("starts on the choose step with the default collection selected and nothing chosen", () => {
    expect(initialImportFlow("c1")).toMatchObject({
      step: "choose",
      file: null,
      targetMode: "existing",
      collectionId: "c1",
      newName: "",
      pending: null,
      error: null,
    });
  });

  it("runs choose, preview in order and back keeps the file, target and typed name", () => {
    let state = withFile(initialImportFlow("c1"));
    const chosen = state.file;

    state = importFlowReducer(state, { type: "targetModeChanged", mode: "new" });
    state = importFlowReducer(state, { type: "nameChanged", name: "Fruit" });
    state = importFlowReducer(state, { type: "previewStarted" });
    expect(state.pending).toBe("preview");

    state = importFlowReducer(state, { type: "previewSucceeded", report });
    expect(state).toMatchObject({ step: "preview", pending: null, report });

    state = importFlowReducer(state, { type: "back" });
    expect(state).toMatchObject({
      step: "choose",
      file: chosen,
      targetMode: "new",
      newName: "Fruit",
      report: null,
    });
  });

  it("keeps the step and everything typed when a request fails", () => {
    let state = withFile(initialImportFlow("c1"));

    state = importFlowReducer(state, { type: "previewStarted" });
    state = importFlowReducer(state, {
      type: "failed",
      error: { messageKey: "errors.network", where: "form" },
    });

    expect(state).toMatchObject({ step: "choose", pending: null, error: { where: "form" } });
    expect(state.file).not.toBeNull();
  });

  it("a new file voids a file error but keeps a name error", () => {
    let state = withFile(initialImportFlow("c1"));

    state = importFlowReducer(state, {
      type: "failed",
      error: { messageKey: "transfer.errors.fileInvalid", where: "file" },
    });
    expect(withFile(state, file("b.csv")).error).toBeNull();

    state = importFlowReducer(state, {
      type: "failed",
      error: { messageKey: "errors.nameTaken", where: "name" },
    });
    expect(withFile(state, file("b.csv")).error?.where).toBe("name");
  });

  it("reset starts over with the given default collection", () => {
    const state = importFlowReducer(withFile(initialImportFlow("c1")), {
      type: "reset",
      collectionId: "c2",
    });

    expect(state).toEqual(initialImportFlow("c2"));
  });
});

describe("targetOf and precheck (D-10, D-14)", () => {
  it("sends the chosen collection, or the trimmed new name", () => {
    const state = initialImportFlow("c1");

    expect(targetOf(state)).toEqual({ kind: "existing", collectionId: "c1" });
    expect(targetOf({ ...state, targetMode: "new", newName: "  Fruit " })).toEqual({
      kind: "new",
      name: "Fruit",
    });
  });

  it("accepts a file at the 2 MB limit and refuses one byte more, no file, or a wrong extension", () => {
    const base = initialImportFlow("c1");

    expect(precheck(base)?.messageKey).toBe("transfer.errors.fileRequired");
    expect(precheck(withFile(base, file("a.csv", IMPORT_MAX_BYTES)))).toBeNull();
    expect(precheck(withFile(base, file("a.csv", IMPORT_MAX_BYTES + 1)))?.messageKey).toBe(
      "transfer.errors.fileTooLarge",
    );
    expect(precheck(withFile(base, file("a.txt")))?.messageKey).toBe("transfer.errors.fileInvalid");
    expect(precheck(withFile(base, file("A.XLSX")))).toBeNull();
    expect(precheck(withFile(base, file("csv")))?.messageKey).toBe("transfer.errors.fileInvalid");
  });

  it("checks the new name only for a new collection: blank, 50 and 51 characters", () => {
    const base = withFile({ ...initialImportFlow("c1"), targetMode: "new" });

    expect(precheck({ ...base, newName: "  " })).toEqual({
      messageKey: "name.errors.required",
      where: "name",
    });
    expect(precheck({ ...base, newName: "x".repeat(50) })).toBeNull();
    expect(precheck({ ...base, newName: "x".repeat(51) })).toEqual({
      messageKey: "name.errors.tooLong",
      where: "name",
    });
    expect(precheck({ ...base, targetMode: "existing", newName: "" })).toBeNull();
  });
});

describe("error routing (D-17, D-18)", () => {
  it("puts file problems under the file, name problems under the name, the rest in the form", () => {
    expect(routePreviewError("IMPORT_MISSING_WORD_COLUMN", "existing")).toEqual({
      messageKey: "transfer.errors.missingWordColumn",
      where: "file",
    });
    expect(routePreviewError("COLLECTION_NAME_TAKEN", "new")).toEqual({
      messageKey: "errors.nameTaken",
      where: "name",
    });
    expect(routePreviewError("COLLECTION_NAME_TAKEN", "existing").where).toBe("form");
    expect(routePreviewError("IMPORT_RATE_LIMITED", "new").where).toBe("form");
    expect(routePreviewError("NETWORK_ERROR", "new")).toEqual({
      messageKey: "errors.network",
      where: "form",
    });
    expect(routePreviewError("SOMETHING_ELSE", "new")).toEqual({
      messageKey: "transfer.errors.importFailed",
      where: "form",
    });
  });

  it("shows every confirm failure as the form alert", () => {
    expect(routeConfirmError("COLLECTION_NAME_TAKEN")).toEqual({
      messageKey: "errors.nameTaken",
      where: "form",
    });
    expect(routeConfirmError("COLLECTION_NOT_FOUND").where).toBe("form");
  });
});
