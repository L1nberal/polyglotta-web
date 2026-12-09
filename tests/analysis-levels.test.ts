import { describe, expect, it } from "vitest";
import {
  HSK_STAGES,
  hskStageOf,
  isHskLevel,
  levelDisplay,
  levelScaleOf,
  levelsForTarget,
  resultLevelScale,
} from "@/features/analysis/levels";
import { CEFR_LEVELS, HSK_LEVELS } from "@/features/analysis/types";

const HSK_DISPLAY: Record<(typeof HSK_LEVELS)[number], string> = {
  hsk1: "HSK 1",
  hsk2: "HSK 2",
  hsk3: "HSK 3",
  hsk4: "HSK 4",
  hsk5: "HSK 5",
  hsk6: "HSK 6",
  "hsk7-9": "HSK 7–9",
};

describe("HSK_LEVELS", () => {
  it("lists hsk1..hsk6 and the single advanced band hsk7-9, lowercase with an ASCII hyphen", () => {
    expect([...HSK_LEVELS]).toEqual(["hsk1", "hsk2", "hsk3", "hsk4", "hsk5", "hsk6", "hsk7-9"]);
  });
});

describe("isHskLevel / levelScaleOf", () => {
  it("is true for every HSK value and false for CEFR and unknown strings", () => {
    for (const level of HSK_LEVELS) {
      expect(isHskLevel(level)).toBe(true);
      expect(levelScaleOf(level)).toBe("hsk");
    }
    for (const level of CEFR_LEVELS) {
      expect(isHskLevel(level)).toBe(false);
      expect(levelScaleOf(level)).toBe("cefr");
    }
    expect(isHskLevel("hsk0")).toBe(false);
    expect(isHskLevel("HSK1")).toBe(false);
    expect(levelScaleOf("whatever")).toBe("cefr");
  });
});

describe("levelsForTarget", () => {
  it("gives HSK levels for zh and CEFR levels for vi and en", () => {
    expect(levelsForTarget("zh")).toEqual([...HSK_LEVELS]);
    expect(levelsForTarget("en")).toEqual([...CEFR_LEVELS]);
    expect(levelsForTarget("vi")).toEqual([...CEFR_LEVELS]);
  });
});

describe("levelDisplay", () => {
  it("prints each HSK value as HSK n, with an en dash for the advanced band", () => {
    for (const level of HSK_LEVELS) expect(levelDisplay(level)).toBe(HSK_DISPLAY[level]);
    expect(levelDisplay("hsk7-9")).toBe("HSK 7–9");
  });

  it("prints a CEFR value as stored", () => {
    for (const level of CEFR_LEVELS) expect(levelDisplay(level)).toBe(level);
  });

  it("prints any other string unchanged and never throws", () => {
    expect(levelDisplay("zz9")).toBe("zz9");
    expect(levelDisplay("")).toBe("");
    expect(levelDisplay("<b>x</b>")).toBe("<b>x</b>");
  });
});

describe("resultLevelScale", () => {
  it("is hsk when any entry holds an HSK value", () => {
    expect(resultLevelScale([{ cefr: "B1" }, { cefr: "hsk3" }])).toBe("hsk");
    expect(resultLevelScale([{ cefr: "hsk7-9" }])).toBe("hsk");
  });

  it("is cefr for CEFR-only, unknown-only and empty results", () => {
    expect(resultLevelScale([{ cefr: "A1" }, { cefr: "C2" }])).toBe("cefr");
    expect(resultLevelScale([{ cefr: "zz9" }])).toBe("cefr");
    expect(resultLevelScale([])).toBe("cefr");
  });
});

describe("hskStageOf / HSK_STAGES", () => {
  it("maps HSK 1-3 to band a, 4-6 to b and 7-9 to c", () => {
    expect(hskStageOf("hsk1")).toBe("a");
    expect(hskStageOf("hsk3")).toBe("a");
    expect(hskStageOf("hsk4")).toBe("b");
    expect(hskStageOf("hsk6")).toBe("b");
    expect(hskStageOf("hsk7-9")).toBe("c");
  });

  it("lists the three stages in order with their labels", () => {
    expect(HSK_STAGES).toEqual([
      { stage: "a", label: "HSK 1–3" },
      { stage: "b", label: "HSK 4–6" },
      { stage: "c", label: "HSK 7–9" },
    ]);
  });
});
