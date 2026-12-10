/**
 * The parts of a video this browser has already analyzed, kept in localStorage so
 * the marks survive a reload. Keyed by video and chunker version: when the server
 * cuts parts differently, the old marks no longer name the same text and are dropped.
 */
const PREFIX = "polyglot.youtube.scanned";

function storageKey(videoId: string, chunkerVersion: number): string {
  return `${PREFIX}:${videoId}:${chunkerVersion}`;
}

export function readScanned(videoId: string, chunkerVersion: number): Set<number> {
  try {
    const raw = window.localStorage.getItem(storageKey(videoId, chunkerVersion));
    const parsed: unknown = raw ? JSON.parse(raw) : [];

    return new Set(Array.isArray(parsed) ? parsed.filter((value) => Number.isInteger(value)) : []);
  } catch {
    return new Set();
  }
}

export function writeScanned(videoId: string, chunkerVersion: number, scanned: ReadonlySet<number>): void {
  try {
    window.localStorage.setItem(storageKey(videoId, chunkerVersion), JSON.stringify([...scanned]));
  } catch {
    // Storage full or blocked: the marks only last for this visit.
  }
}
