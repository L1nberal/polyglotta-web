import type { DetectedLanguage, SupportedLanguage } from "./types";

/** Catalog keys under `analysis` for every error the scan screen can show. */
export type AnalysisErrorKey =
  | "errors.tooShort"
  | "errors.tooLong"
  | "errors.mismatch"
  | "errors.mismatchOther"
  | "errors.unavailable"
  | "errors.invalidOutput"
  | "errors.rateLimited"
  | "errors.generic";

export type AnalysisErrorMessage = {
  key: AnalysisErrorKey;
  /** Set only for `errors.mismatch`: the language the text was detected as. */
  detected?: SupportedLanguage;
};

/**
 * Maps a stable API error code to a catalog key. The UI never renders raw
 * server or provider text (D-07, T-02-15); unknown codes fall back to generic.
 */
export function analysisErrorKey(
  code: string | null,
  detected?: DetectedLanguage | null,
): AnalysisErrorMessage {
  switch (code) {
    case "ANALYSIS_TEXT_TOO_SHORT":
      return { key: "errors.tooShort" };
    case "ANALYSIS_TEXT_TOO_LONG":
      return { key: "errors.tooLong" };
    case "ANALYSIS_LANGUAGE_MISMATCH":
      return detected === "vi" || detected === "en" || detected === "zh"
        ? { key: "errors.mismatch", detected }
        : { key: "errors.mismatchOther" };
    case "ANALYSIS_AI_UNAVAILABLE":
    case "NETWORK_ERROR":
      return { key: "errors.unavailable" };
    case "ANALYSIS_AI_INVALID_OUTPUT":
      return { key: "errors.invalidOutput" };
    case "ANALYSIS_RATE_LIMITED":
      return { key: "errors.rateLimited" };
    default:
      return { key: "errors.generic" };
  }
}
