/**
 * Maps an API error code to a key under the `collections` message namespace.
 * The UI only ever renders catalog copy for a code, never server text (T-03-19);
 * an unknown code falls through to the generic message.
 */
export function collectionErrorKey(code: string): string {
  switch (code) {
    case "COLLECTION_INVALID_INPUT":
      return "errors.nameInvalid";
    case "COLLECTION_NAME_TAKEN":
      return "errors.nameTaken";
    case "COLLECTION_LIMIT_REACHED":
      return "errors.limitReached";
    case "COLLECTION_NOT_FOUND":
      return "errors.notFound";
    case "COLLECTION_DEFAULT_PROTECTED":
      return "errors.defaultProtected";
    case "COLLECTION_RATE_LIMITED":
      return "errors.rateLimited";
    case "NETWORK_ERROR":
      return "errors.network";
    default:
      return "errors.generic";
  }
}

/**
 * Card write routes: COLLECTION_INVALID_INPUT means a bad card field there, not
 * a bad collection name; every other code is shared with the collection routes.
 */
export function cardErrorKey(code: string): string {
  switch (code) {
    case "COLLECTION_INVALID_INPUT":
      return "cards.form.errors.invalid";
    case "CARD_NOT_FOUND":
      return "errors.cardNotFound";
    case "CARD_LIMIT_REACHED":
      return "errors.cardLimitReached";
    default:
      return collectionErrorKey(code);
  }
}
