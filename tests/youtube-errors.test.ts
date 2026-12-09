import { describe, expect, it } from "vitest";
import { youtubeErrorMessage } from "@/features/analysis/youtube/youtube-errors";
import { LOCALES, flatten, loadCatalog } from "./helpers";

const YT = "analysis.youtube" as const;

describe("youtubeErrorMessage: transcript failures (D-15)", () => {
  const table: Array<[string, string, boolean]> = [
    ["YOUTUBE_INVALID_URL", "errors.notVideo", false],
    ["YOUTUBE_NO_CAPTIONS", "errors.noCaptions", false],
    ["YOUTUBE_VIDEO_UNAVAILABLE", "errors.unavailable", false],
    ["YOUTUBE_TOO_LONG", "errors.tooLong", false],
    ["YOUTUBE_FETCH_FAILED", "errors.fetchFailed", true],
    ["NETWORK_ERROR", "errors.fetchFailed", true],
    ["YOUTUBE_RATE_LIMITED", "errors.rateLimited", false],
    ["YOUTUBE_TRANSCRIPT_EXPIRED", "errors.expired", false],
  ];

  for (const [code, key, retry] of table) {
    it(`${code} -> ${key}${retry ? " with retry" : " without retry"}`, () => {
      expect(youtubeErrorMessage(code)).toEqual({ namespace: YT, key, retry });
    });
  }

  it("never tells the learner a video is unavailable or caption-less when YouTube could not be reached", () => {
    const message = youtubeErrorMessage("YOUTUBE_FETCH_FAILED");

    expect(message.key).not.toBe("errors.unavailable");
    expect(message.key).not.toBe("errors.noCaptions");
    expect(message.retry).toBe(true);
  });

  for (const code of ["YOUTUBE_INVALID_INPUT", "INTERNAL_ERROR", "SOMETHING_NEW", "", null]) {
    it(`${String(code)} -> generic with retry`, () => {
      expect(youtubeErrorMessage(code)).toEqual({ namespace: YT, key: "errors.generic", retry: true });
    });
  }
});

describe("youtubeErrorMessage: part failures (D-08)", () => {
  for (const detected of ["vi", "en", "zh"] as const) {
    it(`a mismatch detected as ${detected} names that language`, () => {
      expect(youtubeErrorMessage("ANALYSIS_LANGUAGE_MISMATCH", detected)).toEqual({
        namespace: YT,
        key: "errors.mismatch",
        detected,
        retry: false,
      });
    });
  }

  it("a mismatch with no usable detected language uses the generic mismatch copy", () => {
    for (const detected of [undefined, null, "other"] as const) {
      expect(youtubeErrorMessage("ANALYSIS_LANGUAGE_MISMATCH", detected)).toEqual({
        namespace: YT,
        key: "errors.mismatchOther",
        retry: false,
      });
    }
  });

  const delegated: Array<[string, string]> = [
    ["ANALYSIS_TEXT_TOO_SHORT", "errors.tooShort"],
    ["ANALYSIS_TEXT_TOO_LONG", "errors.tooLong"],
    ["ANALYSIS_AI_UNAVAILABLE", "errors.unavailable"],
    ["ANALYSIS_AI_INVALID_OUTPUT", "errors.invalidOutput"],
    ["ANALYSIS_RATE_LIMITED", "errors.rateLimited"],
    ["ANALYSIS_SOMETHING_NEW", "errors.generic"],
  ];

  for (const [code, key] of delegated) {
    it(`${code} reuses the analysis message ${key}`, () => {
      expect(youtubeErrorMessage(code)).toEqual({ namespace: "analysis", key, retry: false });
    });
  }
});

describe("youtubeErrorMessage: catalog coverage (T-05-25)", () => {
  const codes = [
    "YOUTUBE_INVALID_URL",
    "YOUTUBE_NO_CAPTIONS",
    "YOUTUBE_VIDEO_UNAVAILABLE",
    "YOUTUBE_TOO_LONG",
    "YOUTUBE_FETCH_FAILED",
    "NETWORK_ERROR",
    "YOUTUBE_RATE_LIMITED",
    "YOUTUBE_TRANSCRIPT_EXPIRED",
    "YOUTUBE_INVALID_INPUT",
    "INTERNAL_ERROR",
    "ANALYSIS_LANGUAGE_MISMATCH",
    "ANALYSIS_TEXT_TOO_SHORT",
    "ANALYSIS_TEXT_TOO_LONG",
    "ANALYSIS_AI_UNAVAILABLE",
    "ANALYSIS_AI_INVALID_OUTPUT",
    "ANALYSIS_RATE_LIMITED",
    "ANALYSIS_SOMETHING_NEW",
    "UNKNOWN",
    null,
  ];

  for (const locale of LOCALES) {
    it(`every key the mapper can return exists in the ${locale} catalog`, () => {
      const catalog = flatten(loadCatalog(locale));

      for (const code of codes) {
        for (const detected of [undefined, "vi", "en", "zh"] as const) {
          const message = youtubeErrorMessage(code, detected);

          expect(
            catalog[`${message.namespace}.${message.key}`],
            `${locale}: ${message.namespace}.${message.key} for ${String(code)}`,
          ).toBeTruthy();
        }
      }
    });
  }
});
