/**
 * Locale-independent clock labels for the segment picker (D-11). Digits only, so
 * a label never changes with the learner's number formatting.
 */

const SECONDS_PER_HOUR = 3600;
const EN_DASH = "–";

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

/** Formats whole seconds as M:SS, or H:MM:SS when `withHours` is set. */
export function formatClock(seconds: number, withHours: boolean): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const secs = total % 60;

  if (withHours) {
    const hours = Math.floor(total / SECONDS_PER_HOUR);
    const minutes = Math.floor((total % SECONDS_PER_HOUR) / 60);

    return `${hours}:${pad(minutes)}:${pad(secs)}`;
  }

  return `${Math.floor(total / 60)}:${pad(secs)}`;
}

/**
 * "0:00–1:45" for one segment. Both ends use H:MM:SS once the range ends at or
 * after one hour, so a single range never mixes formats.
 */
export function segmentRange(startSec: number, endSec: number): string {
  const withHours = endSec >= SECONDS_PER_HOUR;

  return `${formatClock(startSec, withHours)}${EN_DASH}${formatClock(endSec, withHours)}`;
}
