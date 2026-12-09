import { analysisErrorKey } from "../analysis-errors";
import type { AnalysisErrorKey } from "../analysis-errors";
import type { DetectedLanguage, SupportedLanguage } from "../types";

/** Catalog keys under `analysis.youtube` for every video failure the entry can show. */
export type YouTubeErrorKey =
  | "errors.notVideo"
  | "errors.noCaptions"
  | "errors.unavailable"
  | "errors.fetchFailed"
  | "errors.tooLong"
  | "errors.rateLimited"
  | "errors.expired"
  | "errors.mismatch"
  | "errors.mismatchOther"
  | "errors.generic";

export type YouTubeErrorMessage =
  | {
      namespace: "analysis.youtube";
      key: YouTubeErrorKey;
      /** Set only for `errors.mismatch`: the language the part was detected as. */
      detected?: SupportedLanguage;
      /** True when Try again makes sense: the failure may pass on its own (D-15). */
      retry: boolean;
    }
  | {
      namespace: "analysis";
      key: AnalysisErrorKey;
      detected?: SupportedLanguage;
      retry: false;
    };

function youtube(key: YouTubeErrorKey, retry = false): YouTubeErrorMessage {
  return { namespace: "analysis.youtube", key, retry };
}

/**
 * Maps a stable API error code (transcript load or part analysis) to a catalog
 * key. Like the pasted-text mapper it never carries server text: the page only
 * ever renders catalog copy (Phase 2 D-07, T-05-25).
 *
 * YOUTUBE_FETCH_FAILED means the server could not reach YouTube, so it must never
 * read as "unavailable" or "no captions": those claims are only made when the
 * server positively knows (D-15).
 */
export function youtubeErrorMessage(
  code: string | null,
  detected?: DetectedLanguage | null,
): YouTubeErrorMessage {
  switch (code) {
    case "YOUTUBE_INVALID_URL":
      return youtube("errors.notVideo");
    case "YOUTUBE_NO_CAPTIONS":
      return youtube("errors.noCaptions");
    case "YOUTUBE_VIDEO_UNAVAILABLE":
      return youtube("errors.unavailable");
    case "YOUTUBE_TOO_LONG":
      return youtube("errors.tooLong");
    case "YOUTUBE_FETCH_FAILED":
    case "NETWORK_ERROR":
      return youtube("errors.fetchFailed", true);
    case "YOUTUBE_RATE_LIMITED":
      return youtube("errors.rateLimited");
    case "YOUTUBE_TRANSCRIPT_EXPIRED":
      return youtube("errors.expired");
    case "ANALYSIS_LANGUAGE_MISMATCH":
      return detected === "vi" || detected === "en" || detected === "zh"
        ? { namespace: "analysis.youtube", key: "errors.mismatch", detected, retry: false }
        : youtube("errors.mismatchOther");
    default:
      break;
  }

  // The rest of the analysis failures read the same for a video part as for pasted text.
  if (code !== null && code.startsWith("ANALYSIS_")) {
    const { key } = analysisErrorKey(code, detected);

    return { namespace: "analysis", key, retry: false };
  }

  return youtube("errors.generic", true);
}
