/**
 * Maps API error codes to message-catalog keys for the study session and the
 * study settings dialog. Codes go in and keys come out: the UI never renders
 * server text (T-04-33), and an unknown code falls through to the generic copy.
 */

/** Key under the `study` namespace for a failed study request. */
export function studyErrorKey(code: string): string {
  switch (code) {
    case "STUDY_RATE_LIMITED":
      return "errors.rateLimited";
    case "STUDY_INVALID_TIME_ZONE":
      return "errors.timeZone";
    case "NETWORK_ERROR":
      return "errors.network";
    default:
      return "errors.generic";
  }
}

/**
 * Key under the `study` namespace for a rating that failed because the queue
 * changed underneath the learner (the card is gone, or no longer due, or its
 * daily limit is used up). Such codes are a notice, not an error; every other
 * code returns null so the caller falls back to studyErrorKey.
 */
export function studyNoticeKey(code: string): string | null {
  switch (code) {
    case "CARD_NOT_FOUND":
      return "notice.cardGone";
    case "STUDY_CARD_NOT_DUE":
    case "STUDY_NEW_LIMIT_REACHED":
    case "STUDY_REVIEW_LIMIT_REACHED":
      return "notice.refreshed";
    default:
      return null;
  }
}

/**
 * Fully qualified key (root translator) for a failed study-settings save. The
 * dialog reads both the collections and study namespaces, so the key carries
 * its namespace.
 */
export function settingsErrorKey(code: string): string {
  switch (code) {
    case "COLLECTION_INVALID_INPUT":
      return "collections.cards.form.errors.invalid";
    case "COLLECTION_NOT_FOUND":
      return "collections.errors.notFound";
    case "COLLECTION_RATE_LIMITED":
      return "collections.errors.rateLimited";
    case "NETWORK_ERROR":
      return "study.errors.network";
    default:
      return "study.errors.generic";
  }
}
