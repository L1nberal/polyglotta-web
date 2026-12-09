import { describe, expect, it } from "vitest";
import { formatClock, segmentRange } from "@/features/analysis/youtube/timeLabel";

describe("formatClock", () => {
  it.each([
    [0, "0:00"],
    [59, "0:59"],
    [105, "1:45"],
    [3599, "59:59"],
  ])("prints %s seconds as %s", (seconds, label) => {
    expect(formatClock(seconds, false)).toBe(label);
  });

  it.each([
    [3600, "1:00:00"],
    [3661, "1:01:01"],
    [0, "0:00:00"],
  ])("prints %s seconds as %s with hours", (seconds, label) => {
    expect(formatClock(seconds, true)).toBe(label);
  });

  it("promotes to hours when asked for a value of an hour or more", () => {
    expect(formatClock(3600, true)).toBe("1:00:00");
    expect(formatClock(3661, true)).toBe("1:01:01");
  });

  it("floors fractional seconds", () => {
    expect(formatClock(104.9, false)).toBe("1:44");
  });

  it("clamps negative and non-finite values to zero", () => {
    expect(formatClock(-5, false)).toBe("0:00");
    expect(formatClock(Number.NaN, false)).toBe("0:00");
    expect(formatClock(Number.POSITIVE_INFINITY, false)).toBe("0:00");
  });
});

describe("segmentRange", () => {
  it("joins two short clocks with an en dash", () => {
    expect(segmentRange(0, 105)).toBe("0:00–1:45");
  });

  it("uses the U+2013 separator, not a hyphen", () => {
    const label = segmentRange(0, 105);

    expect(label.includes("–")).toBe(true);
    expect(label.includes("-")).toBe(false);
  });

  it("switches both ends to H:MM:SS once the range ends at or after one hour", () => {
    expect(segmentRange(3540, 3700)).toBe("0:59:00–1:01:40");
    expect(segmentRange(0, 3600)).toBe("0:00:00–1:00:00");
  });

  it("keeps M:SS while the range ends before one hour", () => {
    expect(segmentRange(3000, 3599)).toBe("50:00–59:59");
  });
});
