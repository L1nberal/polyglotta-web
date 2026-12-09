const DAY_MS = 86_400_000;

type Instant = Date | string | number;

/** Calendar year, month and day of an instant in the given IANA zone, as a UTC day number. */
function localDayNumber(instant: Instant, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(instant));
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);

  return Date.UTC(read("year"), read("month") - 1, read("day")) / DAY_MS;
}

/**
 * Calendar days from `from` to `to` as the learner's local clock reads them in
 * `timeZone` (D-20). Two instants on the same local day give 0 even when their
 * UTC dates differ, and one local midnight between them gives 1.
 */
export function localDayDiff(from: Instant, to: Instant, timeZone: string): number {
  return Math.round(localDayNumber(to, timeZone) - localDayNumber(from, timeZone));
}

export type NextReviewKind = "today" | "tomorrow" | "days";

/** Which next-review sentence to show for a local-day difference. */
export function nextReviewKind(diff: number): NextReviewKind {
  if (diff <= 0) {
    return "today";
  }

  return diff === 1 ? "tomorrow" : "days";
}
